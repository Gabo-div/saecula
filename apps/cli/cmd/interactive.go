package cmd

import (
	"context"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"slices"
	"strconv"
	"strings"

	"charm.land/huh/v2"
	"github.com/spf13/cobra"
	"github.com/spf13/pflag"
)

var interactiveCmd = &cobra.Command{
	Use:     "interactive",
	Aliases: []string{"i"},
	Short:   "Guided mode: pick a command and fill in its flags from menus",
	Long: `Shows every command and, for the one you pick, every flag with its current
value. Change what you need and choose "▶ Run": the wizard prints the
equivalent command line and executes exactly that.

The menus are built from the commands themselves, so whatever works with flags
is also here. When a command fails, its settings stay so you can correct them.
Every menu has a "← Back" option; Ctrl+C leaves.

Running saecula-cli with no arguments in a terminal also starts this mode. Set
ACCESSIBLE=1 for plain numbered prompts that a screen reader can follow.`,
	RunE: runInteractive,
}

func init() {
	rootCmd.AddCommand(interactiveCmd)
}

// Menu entries that are not flags. No flag name can hold a NUL.
const (
	runValue  = "\x00run"
	backValue = "\x00back"
)

const hiddenValue = "••••••"

type wizard struct {
	in  io.Reader
	out io.Writer
}

// isTTY reports whether stdin is an interactive terminal.
func isTTY() bool {
	info, err := os.Stdin.Stat()
	return err == nil && info.Mode()&os.ModeCharDevice != 0
}

func runInteractive(cmd *cobra.Command, _ []string) error {
	if !isTTY() {
		return fmt.Errorf("interactive mode needs a terminal; pass flags to the commands instead")
	}
	w := wizard{in: cmd.InOrStdin(), out: cmd.OutOrStdout()}
	err := w.menu(cmd.Context(), cmd.Root())
	if errors.Is(err, huh.ErrUserAborted) {
		return nil
	}
	return err
}

// ask shows one screen. ThemeBase has no palette of its own, so the terminal's
// colors show through.
func (w wizard) ask(fields ...huh.Field) error {
	return huh.NewForm(huh.NewGroup(fields...)).
		WithTheme(huh.ThemeFunc(huh.ThemeBase)).
		WithAccessible(os.Getenv("ACCESSIBLE") != "").
		WithInput(w.in).
		WithOutput(w.out).
		Run()
}

// menu offers the subcommands of parent until the user goes back.
func (w wizard) menu(ctx context.Context, parent *cobra.Command) error {
	title, leave := parent.Short, "← Back"
	if !parent.HasParent() {
		title, leave = "Saecula CLI — what do you want to do?", "Quit"
	}
	var options []huh.Option[*cobra.Command]
	for _, c := range parent.Commands() {
		if c.IsAvailableCommand() && c.Name() != "interactive" && c.Name() != "completion" {
			options = append(options, huh.NewOption(fmt.Sprintf("%-*s %s", c.NamePadding(), c.Name(), c.Short), c))
		}
	}
	options = append(options, huh.NewOption[*cobra.Command](leave, nil))

	selected := options[0].Value
	for {
		err := w.ask(huh.NewSelect[*cobra.Command]().Title(title).Options(options...).Value(&selected))
		switch {
		case err != nil:
			return err
		case selected == nil:
			return nil
		case selected.HasAvailableSubCommands():
			err = w.menu(ctx, selected)
		default:
			err = w.configure(ctx, selected)
		}
		if err != nil {
			return err
		}
	}
}

// configure shows every flag of cmd until the user runs it or goes back. The
// flags themselves hold the answers, so they are parsed and checked by the
// same code as the command line.
func (w wizard) configure(ctx context.Context, cmd *cobra.Command) error {
	if err := resetFlags(cmd); err != nil {
		return err
	}
	flags := commandFlags(cmd)
	width := 0
	for _, f := range flags {
		width = max(width, len(f.Name))
	}

	selected := runValue
	for {
		options := []huh.Option[string]{huh.NewOption("▶ Run", runValue)}
		for _, f := range flags {
			options = append(options, huh.NewOption(fmt.Sprintf("--%-*s  %s", width, f.Name, flagText(f)), f.Name))
		}
		options = append(options, huh.NewOption("← Back", backValue))

		err := w.ask(huh.NewSelect[string]().
			Title(cmd.Short).
			DescriptionFunc(func() string { return describe(cmd, selected) }, &selected).
			Options(options...).
			Value(&selected))
		if err != nil {
			return err
		}

		switch selected {
		case backValue:
			return nil
		case runValue:
			_, _ = fmt.Fprintf(w.out, "$ %s\n\n", commandLine(cmd))
			if execute(ctx, cmd) == nil {
				return nil
			}
		default:
			if err := w.edit(cmd.Flag(selected)); err != nil {
				return err
			}
		}
	}
}

func describe(cmd *cobra.Command, selected string) string {
	switch selected {
	case runValue:
		return commandLine(cmd)
	case backValue:
		return "Forget these settings"
	default:
		return cmd.Flag(selected).Usage
	}
}

// edit asks for the value of one flag, with the prompt its type calls for.
func (w wizard) edit(f *pflag.Flag) error {
	title := "--" + f.Name
	switch v := f.Value.(type) {
	case *choice:
		var options []huh.Option[string]
		for _, o := range v.options {
			options = append(options, huh.NewOption(o.label, o.value))
		}
		value := v.String()
		if err := w.ask(huh.NewSelect[string]().Title(title).Description(f.Usage).Options(options...).Value(&value)); err != nil {
			return err
		}
		return v.Set(value)
	case pflag.SliceValue:
		return w.editList(f, v)
	}
	if f.Value.Type() == "bool" {
		return f.Value.Set(strconv.FormatBool(f.Value.String() != "true"))
	}

	value := f.Value.String()
	if value == "0" && f.DefValue == "0" {
		value = ""
	}
	input := huh.NewInput().Title(title).Description(f.Usage).
		Suggestions(nearbyFiles(f)).
		Validate(func(s string) error { return setFlag(f, s) }).
		Value(&value)
	if isSecret(f) {
		input.EchoMode(huh.EchoModePassword)
	}
	if err := w.ask(input); err != nil {
		return err
	}
	return setFlag(f, value)
}

// editList picks among the files nearby and the values already there, and
// takes one more typed by hand.
func (w wizard) editList(f *pflag.Flag, list pflag.SliceValue) error {
	values := list.GetSlice()
	known := append(nearbyFiles(f), values...)
	slices.Sort(known)
	known = slices.Compact(known)

	var fields []huh.Field
	if len(known) > 0 {
		fields = append(fields, huh.NewMultiSelect[string]().
			Title("--"+f.Name).
			Description(f.Usage).
			Options(huh.NewOptions(known...)...).
			Value(&values))
	}
	var another string
	fields = append(fields, huh.NewInput().Title("Add another (optional)").Value(&another))
	if err := w.ask(fields...); err != nil {
		return err
	}
	if another = strings.TrimSpace(another); another != "" {
		values = append(values, another)
	}
	return list.Replace(values)
}

func setFlag(f *pflag.Flag, s string) error {
	s = strings.TrimSpace(s)
	if s == "" && f.Value.Type() != "string" {
		s = f.DefValue
	}
	return f.Value.Set(s)
}

// nearbyFiles lists the files a flag marked with MarkFlagFilename could take,
// from ./data and the current directory.
func nearbyFiles(f *pflag.Flag) []string {
	var files []string
	for _, extension := range f.Annotations[cobra.BashCompFilenameExt] {
		for _, dir := range []string{"data", "."} {
			matches, _ := filepath.Glob(filepath.Join(dir, "*."+extension))
			files = append(files, matches...)
		}
	}
	return files
}

// commandFlags returns every flag cmd accepts, in the order they were
// registered.
func commandFlags(cmd *cobra.Command) []*pflag.Flag {
	cmd.InheritedFlags() // merges the parents' persistent flags into cmd.Flags()
	cmd.Flags().SortFlags = false
	var flags []*pflag.Flag
	cmd.Flags().VisitAll(func(f *pflag.Flag) {
		if f.Name != "help" && !f.Hidden {
			flags = append(flags, f)
		}
	})
	return flags
}

func resetFlags(cmd *cobra.Command) error {
	for _, f := range commandFlags(cmd) {
		f.Changed = false
		var err error
		if list, ok := f.Value.(pflag.SliceValue); ok {
			err = list.Replace(nil)
		} else {
			err = f.Value.Set(f.DefValue)
		}
		if err != nil {
			return fmt.Errorf("reset --%s: %w", f.Name, err)
		}
	}
	return nil
}

// flagText is a flag's current value as the settings screen shows it.
func flagText(f *pflag.Flag) string {
	text := f.Value.String()
	if list, ok := f.Value.(pflag.SliceValue); ok {
		text = strings.Join(list.GetSlice(), ", ")
	}
	switch {
	case text == "" || text == "0" && f.DefValue == "0":
		return "—"
	case isSecret(f):
		return hiddenValue
	}
	return text
}

// flagArgs writes the current value of f as command-line arguments: none when
// it is the default.
func flagArgs(f *pflag.Flag) []string {
	if list, ok := f.Value.(pflag.SliceValue); ok {
		var args []string
		for _, v := range list.GetSlice() {
			args = append(args, "--"+f.Name+"="+v)
		}
		return args
	}
	value := f.Value.String()
	switch {
	case value == f.DefValue:
		return nil
	case value != "" && value == f.NoOptDefVal:
		return []string{"--" + f.Name}
	}
	return []string{"--" + f.Name + "=" + value}
}

// commandLine is what the user would type to run cmd with its current flags.
func commandLine(cmd *cobra.Command) string {
	line := cmd.CommandPath()
	for _, f := range commandFlags(cmd) {
		args := flagArgs(f)
		if isSecret(f) && args != nil {
			args = []string{"--" + f.Name + "=" + hiddenValue}
		}
		for _, arg := range args {
			if strings.ContainsAny(arg, " \t\"'`$&|;<>()*?[]{}!#~\\") {
				arg = "'" + strings.ReplaceAll(arg, "'", `'\''`) + "'"
			}
			line += " " + arg
		}
	}
	return line
}

// execute runs cmd with its current flags the way the shell would: through the
// root command, as arguments.
func execute(ctx context.Context, cmd *cobra.Command) error {
	args := strings.Fields(cmd.CommandPath())[1:]
	for _, f := range commandFlags(cmd) {
		args = append(args, flagArgs(f)...)
	}
	if err := resetFlags(cmd); err != nil {
		return err
	}
	root := cmd.Root()
	root.SetArgs(args)
	return root.ExecuteContext(ctx)
}
