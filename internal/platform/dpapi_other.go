//go:build !windows

package platform

import "errors"

var ErrUnsupported = errors.New("DPAPI is only available on Windows")

func Protect(plain []byte) ([]byte, error) {
	return nil, ErrUnsupported
}

func Unprotect(protected []byte) ([]byte, error) {
	return nil, ErrUnsupported
}
