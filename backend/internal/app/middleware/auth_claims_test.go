package middleware

import (
	"testing"

	"github.com/golang-jwt/jwt/v5"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

const testIssuer = "https://dex.example.test"

func TestIdentityFromClaims_ExtractsProfileClaims(t *testing.T) {
	identity, err := identityFromClaims(jwt.MapClaims{
		"iss":                testIssuer,
		"sub":                "user-123",
		"email":              "admin@example.com",
		"email_verified":     true,
		"name":               "Ada Admin",
		"preferred_username": "ada",
		"groups":             []any{"crew", "admins"},
	}, testIssuer)
	require.NoError(t, err)

	assert.Equal(t, "user-123", identity.UserID)
	assert.Equal(t, "admin@example.com", identity.Email)
	require.NotNil(t, identity.EmailVerified)
	assert.True(t, *identity.EmailVerified)
	assert.Equal(t, "Ada Admin", identity.Name)
	assert.Equal(t, "ada", identity.PreferredUsername)
	assert.Equal(t, []string{"crew", "admins"}, identity.Groups)
}

func TestIdentityFromClaims_OptionalClaimsMissing(t *testing.T) {
	identity, err := identityFromClaims(jwt.MapClaims{"iss": testIssuer, "sub": "user-123"}, testIssuer)
	require.NoError(t, err)

	assert.Empty(t, identity.Email)
	assert.Nil(t, identity.EmailVerified)
	assert.Empty(t, identity.Name)
	assert.Empty(t, identity.PreferredUsername)
}

func TestIdentityFromClaims_RejectsWrongIssuer(t *testing.T) {
	_, err := identityFromClaims(jwt.MapClaims{"iss": "https://evil.test", "sub": "x"}, testIssuer)
	assert.Error(t, err)
}

func TestIdentityFromClaims_RejectsMissingSubject(t *testing.T) {
	_, err := identityFromClaims(jwt.MapClaims{"iss": testIssuer}, testIssuer)
	assert.Error(t, err)
}
