package cmd

import (
	"fmt"
	"strings"

	"github.com/spf13/cobra"
	"github.com/spf13/pflag"
)

// choice is a string flag limited to a fixed list. That one list validates the
// command line, documents the flag in --help and fills the select in
// interactive mode.
type choice struct {
	target  *string
	options []choiceOption
}

type choiceOption struct{ value, label string }

var languageOptions = []choiceOption{
	{"en", "English"},
	{"es", "Spanish"},
	{"la", "Latin"},
}

func choiceVar(flags *pflag.FlagSet, target *string, name, def, usage string, options []choiceOption) {
	c := &choice{target, options}
	cobra.CheckErr(c.Set(def))
	flags.Var(c, name, usage)
}

func (c *choice) String() string { return *c.target }

func (c *choice) Set(s string) error {
	for _, o := range c.options {
		if o.value == s {
			*c.target = s
			return nil
		}
	}
	return fmt.Errorf("want one of %s", c.Type())
}

// Type is what --help prints after the flag name.
func (c *choice) Type() string {
	var values []string
	for _, o := range c.options {
		if o.value != "" {
			values = append(values, o.value)
		}
	}
	return strings.Join(values, "|")
}

// markJSONFile makes shell completion and interactive mode suggest JSON files.
func markJSONFile(flags *pflag.FlagSet, name string) {
	cobra.CheckErr(cobra.MarkFlagFilename(flags, name, "json"))
}

const secretAnnotation = "secret"

// markSecret keeps the flag's value off the screen in interactive mode.
func markSecret(flags *pflag.FlagSet, name string) {
	cobra.CheckErr(flags.SetAnnotation(name, secretAnnotation, []string{"true"}))
}

func isSecret(f *pflag.Flag) bool { return f.Annotations[secretAnnotation] != nil }
