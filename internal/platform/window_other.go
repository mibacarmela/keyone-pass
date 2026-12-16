//go:build !windows

package platform

import "errors"

type WindowHandle uintptr

func CaptureForegroundWindow() WindowHandle        { return 0 }
func (h WindowHandle) IsValid() bool              { return false }
func (h WindowHandle) RestoreFocus() error         { return errors.New("not supported") }
func FindWindowByTitle(title string) WindowHandle { return 0 }
func (h WindowHandle) Show()                      {}
func (h WindowHandle) Hide()                      {}
func (h WindowHandle) SetAlwaysOnTop(on bool)     {}
