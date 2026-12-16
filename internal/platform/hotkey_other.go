//go:build !windows

package platform

import "errors"

type Hotkey struct {
	Modifiers uint32
	Key       uint32
}

func DefaultQuickAccessHotkey() Hotkey { return Hotkey{} }

type HotkeyManager struct{}

func NewHotkeyManager(onHotkey func()) *HotkeyManager { return &HotkeyManager{} }
func (m *HotkeyManager) Start() error                  { return errors.New("global hotkey not supported on this platform") }
func (m *HotkeyManager) Stop()                         {}
