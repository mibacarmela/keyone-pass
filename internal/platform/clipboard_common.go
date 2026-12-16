package platform

import (
	"crypto/subtle"
	"time"
)

// ShouldClearClipboard reports whether the clipboard should be cleared.
// We only clear when the current clipboard content exactly matches the value
// KeyOne Pass copied. This prevents overwriting newer user/copied content.
func ShouldClearClipboard(current, expected string) bool {
	if expected == "" {
		return false
	}
	if len(current) != len(expected) {
		return false
	}
	return subtle.ConstantTimeCompare([]byte(current), []byte(expected)) == 1
}

// ClipboardClearDelay normalizes a clipboard clear delay.
func ClipboardClearDelay(seconds int) time.Duration {
	if seconds <= 0 {
		seconds = 20
	}
	if seconds > 300 {
		seconds = 300
	}
	return time.Duration(seconds) * time.Second
}
