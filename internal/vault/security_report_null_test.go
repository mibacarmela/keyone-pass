package vault

import (
	"encoding/json"
	"strings"
	"testing"
)

func TestSecurityReportEmptyFindingsSerializeAsArrays(t *testing.T) {
	s := newTestService(t)
	if err := s.Initialize([]byte("long master password")); err != nil {
		t.Fatalf("Initialize: %v", err)
	}
	if err := s.Unlock([]byte("long master password")); err != nil {
		t.Fatalf("Unlock: %v", err)
	}

	report, err := s.SecurityReport()
	if err != nil {
		t.Fatalf("SecurityReport: %v", err)
	}
	if report.Weak == nil || report.Reused == nil || report.Duplicates == nil {
		t.Fatalf("finding slices must not be nil: %+v", report)
	}

	data, err := json.Marshal(report)
	if err != nil {
		t.Fatalf("Marshal: %v", err)
	}
	for _, field := range []string{`"weak":[]`, `"reused":[]`, `"duplicates":[]`} {
		if !strings.Contains(string(data), field) {
			t.Fatalf("JSON %s should contain %s", data, field)
		}
	}
}
