//go:build !windows

package platform

import (
	"errors"
	"time"
)

func CopyText(text string) error { return errors.New("clipboard not supported on this platform") }
func ReadText() (string, error)  { return "", errors.New("clipboard not supported on this platform") }
func ClearIfEquals(expected string) (bool, error) {
	return false, errors.New("clipboard not supported on this platform")
}
func CopyTextWithAutoClear(text string, delay time.Duration) (func(), error) {
	return func() {}, errors.New("clipboard not supported on this platform")
}
