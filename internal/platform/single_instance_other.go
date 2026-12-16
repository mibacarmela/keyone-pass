//go:build !windows

package platform

import "errors"

type SingleInstance struct{}

func AcquireSingleInstance(name string) (*SingleInstance, error) { return &SingleInstance{}, nil }
func (s *SingleInstance) Release()                               {}
var ErrAlreadyRunning = errors.New("another instance of KeyOne Pass is already running")
