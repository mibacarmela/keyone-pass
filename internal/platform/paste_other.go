//go:build !windows

package platform

import "errors"

func SendCtrlV() error { return errors.New("paste not supported on this platform") }
