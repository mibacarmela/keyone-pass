//go:build windows

package platform

import (
	"errors"
	"unsafe"

	"golang.org/x/sys/windows"
)

var (
	crypt32                    = windows.NewLazySystemDLL("crypt32.dll")
	procCryptProtectData       = crypt32.NewProc("CryptProtectData")
	procCryptUnprotectData     = crypt32.NewProc("CryptUnprotectData")
	ErrDPAPI                   = errors.New("Windows DPAPI operation failed")
	CRYPTPROTECT_UI_FORBIDDEN  = 0x1
)

type dataBlob struct {
	cbData uint32
	pbData *byte
}

func blob(b []byte) dataBlob {
	if len(b) == 0 {
		return dataBlob{}
	}
	return dataBlob{uint32(len(b)), &b[0]}
}

func bytesFromBlob(b dataBlob) []byte {
	if b.cbData == 0 || b.pbData == nil {
		return nil
	}
	return unsafe.Slice(b.pbData, b.cbData)
}

// Protect encrypts data for the current Windows user using DPAPI.
func Protect(plain []byte) ([]byte, error) {
	in := blob(plain)
	var out dataBlob
	r, _, err := procCryptProtectData.Call(
		uintptr(unsafe.Pointer(&in)), 0, 0, 0, 0,
		uintptr(CRYPTPROTECT_UI_FORBIDDEN), uintptr(unsafe.Pointer(&out)))
	if r == 0 {
		return nil, errors.Join(ErrDPAPI, err)
	}
	defer windows.LocalFree(windows.Handle(unsafe.Pointer(out.pbData)))
	result := make([]byte, out.cbData)
	copy(result, bytesFromBlob(out))
	return result, nil
}

// Unprotect decrypts data protected for the current Windows user.
func Unprotect(protected []byte) ([]byte, error) {
	in := blob(protected)
	var out dataBlob
	r, _, err := procCryptUnprotectData.Call(
		uintptr(unsafe.Pointer(&in)), 0, 0, 0, 0,
		uintptr(CRYPTPROTECT_UI_FORBIDDEN), uintptr(unsafe.Pointer(&out)))
	if r == 0 {
		return nil, errors.Join(ErrDPAPI, err)
	}
	defer windows.LocalFree(windows.Handle(unsafe.Pointer(out.pbData)))
	result := make([]byte, out.cbData)
	copy(result, bytesFromBlob(out))
	return result, nil
}
