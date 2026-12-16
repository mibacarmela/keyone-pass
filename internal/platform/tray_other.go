//go:build !windows

package platform

type TrayCallbacks struct {
	OnOpen        func()
	OnQuickAccess func()
	OnLock        func()
	OnSettings    func()
	OnExit        func()
	OnSessionLock func()
}

type TrayManager struct{}

func NewTrayManager(cb TrayCallbacks) *TrayManager { return &TrayManager{} }
func (t *TrayManager) Start() error                  { return nil }
func (t *TrayManager) Stop()                         {}
