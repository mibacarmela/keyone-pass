//go:build windows

package platform

import (
	"errors"
	"time"
	"unsafe"
)

var procSendInput = user32.NewProc("SendInput")

const (
	inputKeyboard    = 1
	keyeventfKeyup   = 0x0002
	vkControl        = 0x11
	vkV              = 0x56
)

type keyboardInput struct {
	wVk         uint16
	wScan       uint16
	dwFlags     uint32
	time        uint32
	dwExtraInfo uintptr
}

type input struct {
	typ uint32
	_   uint32 // padding for alignment on 64-bit
	ki  keyboardInput
	_   uint64 // padding to match INPUT union size
}

func SendCtrlV() error {
	inputs := []input{
		{typ: inputKeyboard, ki: keyboardInput{wVk: vkControl}},
		{typ: inputKeyboard, ki: keyboardInput{wVk: vkV}},
		{typ: inputKeyboard, ki: keyboardInput{wVk: vkV, dwFlags: keyeventfKeyup}},
		{typ: inputKeyboard, ki: keyboardInput{wVk: vkControl, dwFlags: keyeventfKeyup}},
	}
	// Small delay to let target window receive focus.
	time.Sleep(80 * time.Millisecond)
	n, _, err := procSendInput.Call(
		uintptr(len(inputs)),
		uintptr(unsafe.Pointer(&inputs[0])),
		uintptr(unsafe.Sizeof(inputs[0])),
	)
	if n != uintptr(len(inputs)) {
		return errors.New("send input failed: " + err.Error())
	}
	return nil
}
