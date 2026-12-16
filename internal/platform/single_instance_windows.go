//go:build windows

package platform

import (
	"errors"
	"unsafe"

	"golang.org/x/sys/windows"
)

var procCreateMutexW = kernel32.NewProc("CreateMutexW")

type SingleInstance struct {
	handle windows.Handle
}

func AcquireSingleInstance(name string) (*SingleInstance, error) {
	namePtr, err := windows.UTF16PtrFromString(name)
	if err != nil {
		return nil, err
	}
	h, _, _ := procCreateMutexW.Call(0, 0, uintptr(unsafe.Pointer(namePtr)))
	if h == 0 {
		return nil, errors.New("could not create instance mutex")
	}
	if windows.GetLastError() == windows.ERROR_ALREADY_EXISTS {
		windows.CloseHandle(windows.Handle(h))
		return nil, errors.New("another instance of KeyOne Pass is already running")
	}
	return &SingleInstance{handle: windows.Handle(h)}, nil
}

func (s *SingleInstance) Release() {
	if s == nil || s.handle == 0 {
		return
	}
	windows.CloseHandle(s.handle)
	s.handle = 0
}
