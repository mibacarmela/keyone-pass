package platform

import "testing"

func TestShouldClearClipboard(t *testing.T) {
	if !ShouldClearClipboard("secret", "secret") {
		t.Fatal("expected clear when equal")
	}
	if ShouldClearClipboard("new value", "secret") {
		t.Fatal("must not clear when clipboard changed")
	}
	if ShouldClearClipboard("", "secret") {
		t.Fatal("must not clear empty clipboard")
	}
	if ShouldClearClipboard("secret", "") {
		t.Fatal("must not clear when expected empty")
	}
}

func TestClipboardClearDelay(t *testing.T) {
	if ClipboardClearDelay(0).Seconds() != 20 {
		t.Fatal("default delay expected")
	}
	if ClipboardClearDelay(5).Seconds() != 5 {
		t.Fatal("explicit delay expected")
	}
	if ClipboardClearDelay(9999).Seconds() != 300 {
		t.Fatal("cap expected")
	}
}
