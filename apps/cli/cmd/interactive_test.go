package cmd

import (
	"bytes"
	"context"
	"errors"
	"slices"
	"strconv"
	"strings"
	"testing"
	"testing/iotest"

	"github.com/spf13/cobra"
	"github.com/spf13/pflag"
)

// scripted answers the wizard's prompts one line at a time. Selects take the
// number of the option, counted from 1.
func scripted(t *testing.T, answers ...string) (wizard, *bytes.Buffer) {
	t.Helper()
	t.Setenv("ACCESSIBLE", "1")
	out := &bytes.Buffer{}
	in := strings.NewReader(strings.Join(answers, "\n") + "\n")
	return wizard{in: iotest.OneByteReader(in), out: out}, out
}

// lastOption picks the last entry of a menu that should have n of them. The
// numbers past the end are refused, so a menu with missing entries still ends
// and the test can say which ones are missing.
func lastOption(n int) []string {
	var lines []string
	for ; n > 0; n-- {
		lines = append(lines, strconv.Itoa(n))
	}
	return lines
}

func userCommands(parent *cobra.Command) []*cobra.Command {
	var found []*cobra.Command
	for _, c := range parent.Commands() {
		if slices.Contains([]string{"help", "completion", "interactive"}, c.Name()) {
			continue
		}
		found = append(found, c)
	}
	return found
}

func flagNames(c *cobra.Command) []string {
	var names []string
	c.InheritedFlags()
	c.Flags().VisitAll(func(f *pflag.Flag) {
		if f.Name != "help" {
			names = append(names, f.Name)
		}
	})
	return names
}

func TestInteractiveModeOffersEveryCommandAndFlag(t *testing.T) {
	var offersAll func(parent *cobra.Command) []*cobra.Command
	offersAll = func(parent *cobra.Command) []*cobra.Command {
		children := userCommands(parent)
		w, out := scripted(t, lastOption(len(children)+1)...)
		if err := w.menu(context.Background(), parent); err != nil {
			t.Fatal(err)
		}

		var leaves []*cobra.Command
		for _, c := range children {
			if !strings.Contains(out.String(), ". "+c.Name()+" ") {
				t.Errorf("the menu of %q does not offer %q:\n%s", parent.CommandPath(), c.Name(), out)
			}
			if c.HasSubCommands() {
				leaves = append(leaves, offersAll(c)...)
				continue
			}
			leaves = append(leaves, c)
		}

		if parent.Runnable() && !slices.ContainsFunc(leaves, func(leaf *cobra.Command) bool {
			return !slices.ContainsFunc(flagNames(parent), func(name string) bool { return leaf.Flags().Lookup(name) == nil })
		}) {
			t.Errorf("%q takes flags that none of its subcommands has, so interactive mode cannot reach them: %v",
				parent.CommandPath(), flagNames(parent))
		}
		return leaves
	}

	for _, c := range offersAll(rootCmd) {
		names := flagNames(c)
		w, out := scripted(t, lastOption(len(names)+2)...)
		if err := w.configure(context.Background(), c); err != nil {
			t.Fatal(err)
		}
		for _, name := range names {
			if !strings.Contains(out.String(), "--"+name+" ") {
				t.Errorf("interactive mode does not offer --%s of %q:\n%s", name, c.CommandPath(), out)
			}
			f := c.Flags().Lookup(name)
			if _, list := f.Value.(pflag.SliceValue); list && f.DefValue != "[]" {
				t.Errorf("%q: list flag --%s has a default, which interactive mode cannot restore", c.CommandPath(), name)
			}
		}
		if c.Use != c.Name() {
			t.Errorf("%q takes positional arguments, which interactive mode cannot ask for: use a flag", c.CommandPath())
		}
	}
}

type toolRun struct {
	lang, note, token string
	year              int
	fill              bool
	files             []string
}

// newTool is a command tree the wizard knows nothing about.
func newTool(run func(toolRun) error) *cobra.Command {
	var got toolRun
	leaf := &cobra.Command{
		Use: "leaf", Short: "Do it",
		RunE: func(*cobra.Command, []string) error { return run(got) },
	}
	flags := leaf.Flags()
	choiceVar(flags, &got.lang, "lang", "en", "edition", []choiceOption{{"en", "English"}, {"es", "Spanish"}})
	flags.BoolVar(&got.fill, "fill", false, "fill the year")
	flags.IntVar(&got.year, "year", 0, "civil year")
	flags.StringVar(&got.note, "note", "", "free text")
	flags.StringVar(&got.token, "token", "hunter2", "a password")
	markSecret(flags, "token")
	flags.StringArrayVar(&got.files, "file", nil, "document (repeatable)")

	group := &cobra.Command{Use: "group", Short: "Group"}
	group.AddCommand(leaf)
	root := &cobra.Command{Use: "tool", SilenceUsage: true}
	root.AddCommand(group)
	return root
}

// Options of newTool's leaf screen, in the order the flags were registered.
const (
	optRun = iota + 1
	optLang
	optFill
	optYear
	optNote
	optToken
	optFile
	optBack
)

func answers(steps ...any) []string {
	var lines []string
	for _, step := range steps {
		if n, ok := step.(int); ok {
			lines = append(lines, strconv.Itoa(n))
			continue
		}
		lines = append(lines, step.(string))
	}
	return lines
}

func TestInteractiveModeRunsTheCommandLineItShows(t *testing.T) {
	var runs []toolRun
	root := newTool(func(got toolRun) error { runs = append(runs, got); return nil })

	w, out := scripted(t, answers(
		1, 1, // group, leaf
		optLang, 2,
		optFill,
		optYear, "soon", "2026",
		optNote, "two words",
		optFile, "a.json",
		optFile, 0, "b.json",
		optRun,
		1, optRun, // the same command again, untouched
		2, 2, // back, quit
	)...)
	if err := w.menu(context.Background(), root); err != nil {
		t.Fatal(err)
	}

	if len(runs) != 2 {
		t.Fatalf("got %d runs, want 2:\n%s", len(runs), out)
	}
	first, second := runs[0], runs[1]
	if first.lang != "es" || !first.fill || first.year != 2026 || first.note != "two words" ||
		!slices.Equal(first.files, []string{"a.json", "b.json"}) {
		t.Errorf("the answers did not reach the command: %+v", first)
	}
	if second.lang != "en" || second.fill || second.year != 0 || second.note != "" || len(second.files) != 0 {
		t.Errorf("the second run must start from the defaults, got %+v", second)
	}
	if want := "$ tool group leaf --lang=es --fill --year=2026 '--note=two words' --file=a.json --file=b.json\n"; !strings.Contains(out.String(), want) {
		t.Errorf("missing %q in:\n%s", want, out)
	}
	if !strings.Contains(out.String(), "invalid syntax") {
		t.Errorf("a year that is not a number must be refused while typing it:\n%s", out)
	}
}

func TestInteractiveModeKeepsTheSettingsWhenTheCommandFails(t *testing.T) {
	var years []int
	root := newTool(func(got toolRun) error {
		years = append(years, got.year)
		if len(years) == 1 {
			return errors.New("database is down")
		}
		return nil
	})
	root.SetErr(&bytes.Buffer{})

	w, out := scripted(t, answers(1, 1, optYear, "2026", optRun, optRun, 2, 2)...)
	if err := w.menu(context.Background(), root); err != nil {
		t.Fatal(err)
	}
	if !slices.Equal(years, []int{2026, 2026}) {
		t.Errorf("got years %v, want the year kept for the retry:\n%s", years, out)
	}
}

func TestInteractiveModeNeverShowsSecrets(t *testing.T) {
	var token string
	root := newTool(func(got toolRun) error { token = got.token; return nil })
	leaf, _, err := root.Find([]string{"group", "leaf"})
	if err != nil {
		t.Fatal(err)
	}

	w, out := scripted(t, answers(optBack)...)
	if err := w.configure(context.Background(), leaf); err != nil {
		t.Fatal(err)
	}
	if strings.Contains(out.String(), "hunter2") {
		t.Errorf("the settings show the secret:\n%s", out)
	}

	if err := leaf.Flags().Lookup("token").Value.Set("swordfish"); err != nil {
		t.Fatal(err)
	}
	if line := commandLine(leaf); strings.Contains(line, "swordfish") || !strings.Contains(line, "--token=") {
		t.Errorf("the command line must name the flag and hide its value, got %q", line)
	}
	if err := execute(context.Background(), leaf); err != nil {
		t.Fatal(err)
	}
	if token != "swordfish" {
		t.Errorf("the command got token %q", token)
	}
}

func TestChoiceFlagsRefuseOtherValues(t *testing.T) {
	for _, args := range [][]string{
		{"--source", "kjv"},
		{"scrape", "--source", "kjv"},
		{"scrape", "bible", "--source", "kjv"},
		{"scrape", "readings", "--source", "kjv"},
		{"scrape", "catechism", "--lang", "fr"},
		{"scrape", "citations", "--lang", "fr"},
	} {
		c, rest, err := rootCmd.Find(args)
		if err != nil {
			t.Fatal(err)
		}
		if err := c.ParseFlags(rest); err == nil || !strings.Contains(err.Error(), "want one of") {
			t.Errorf("%v: got error %v, want the list of valid values", args, err)
		}
	}
}
