package organizerimport

import (
	"strings"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestParse_RequiredAndOptionalColumns(t *testing.T) {
	csvData := "handle,email,realname,languages,demozoo_id,first_year_as_organizer,pronouns\n" +
		"Ada,ada@example.com,Ada Lovelace,de|EN,1234,2015,she/her\n" +
		"Bob,bob@example.com,,,,,\n"

	rows, issues, err := Parse(strings.NewReader(csvData))
	require.NoError(t, err)
	require.Empty(t, issues)
	require.Len(t, rows, 2)

	ada := rows[0].Organizer
	assert.Equal(t, 2, rows[0].Line)
	assert.Equal(t, "Ada", ada.Handle)
	assert.Equal(t, "ada@example.com", ada.Email)
	assert.Equal(t, "Ada Lovelace", ada.Realname)
	assert.Equal(t, []string{"de", "en"}, ada.Languages)
	require.NotNil(t, ada.DemozooID)
	assert.Equal(t, uint(1234), *ada.DemozooID)
	require.NotNil(t, ada.FirstYearAsOrganizer)
	assert.Equal(t, 2015, *ada.FirstYearAsOrganizer)
	assert.Equal(t, "she/her", ada.Pronouns)

	bob := rows[1].Organizer
	assert.Nil(t, bob.DemozooID)
	assert.Nil(t, bob.FirstYearAsOrganizer)
	assert.Equal(t, []string{}, bob.Languages)
}

func TestParse_SemicolonBOMAndHeaderCase(t *testing.T) {
	csvData := "\xef\xbb\xbfHandle; E-Mail ;Email\n"
	_, issues, err := Parse(strings.NewReader(csvData))
	require.NoError(t, err)
	require.Len(t, issues, 1)
	assert.Equal(t, "e-mail", issues[0].Column)

	csvData = "\xef\xbb\xbfHandle; EMAIL ;Realname\nAda;ada@example.com;Ada Lovelace\n\n"
	rows, issues, err := Parse(strings.NewReader(csvData))
	require.NoError(t, err)
	require.Empty(t, issues)
	require.Len(t, rows, 1)
	assert.Equal(t, "Ada Lovelace", rows[0].Organizer.Realname)
}

func TestParse_MissingRequiredColumn(t *testing.T) {
	_, issues, err := Parse(strings.NewReader("handle,realname\nAda,Ada Lovelace\n"))
	require.NoError(t, err)
	require.Len(t, issues, 1)
	assert.Equal(t, Issue{Line: 1, Column: "email", Message: "required column is missing"}, issues[0])
}

func TestParse_ReportsAllRowIssues(t *testing.T) {
	csvData := "handle,email,slack_profile_url,first_year_as_organizer,demozoo_id\n" +
		",ada@example.com,,,\n" +
		"Bob,not-an-email,,,\n" +
		"Cid,cid@example.com,https://example.com,1970,abc\n" +
		"Dup,ADA@example.com,,,\n" +
		"Ok,ok@example.com,,,\n"

	rows, issues, err := Parse(strings.NewReader(csvData))
	require.NoError(t, err)
	require.Len(t, rows, 1)
	assert.Equal(t, "Ok", rows[0].Organizer.Handle)

	got := map[int][]string{}
	for _, issue := range issues {
		got[issue.Line] = append(got[issue.Line], issue.Column)
	}

	assert.Equal(t, map[int][]string{
		2: {"handle"},
		3: {"email"},
		4: {"slack_profile_url", "demozoo_id", "first_year_as_organizer"},
		5: {"email"},
	}, got)
}

func TestParse_EmptyFile(t *testing.T) {
	_, _, err := Parse(strings.NewReader("  \n"))
	assert.ErrorIs(t, err, ErrEmptyFile)

	_, issues, err := Parse(strings.NewReader("handle,email\n"))
	require.NoError(t, err)
	require.Len(t, issues, 1)
	assert.Equal(t, "the file contains no data rows", issues[0].Message)
}

func TestIsPlainEmailAddress(t *testing.T) {
	assert.True(t, isPlainEmailAddress("ada@example.com"))
	assert.False(t, isPlainEmailAddress("Ada <ada@example.com>"))
	assert.False(t, isPlainEmailAddress("ada"))
}

func TestParse_DiscordColumns(t *testing.T) {
	csvData := "handle,email,discord_handle,discord_user_id\n" +
		"Ada,ada@example.com,ada.lovelace,80351110224678912\n" +
		"Bob,bob@example.com,bob,12345\n"

	rows, issues, err := Parse(strings.NewReader(csvData))
	require.NoError(t, err)
	require.Len(t, rows, 1)
	assert.Equal(t, "ada.lovelace", rows[0].Organizer.DiscordHandle)
	assert.Equal(t, "80351110224678912", rows[0].Organizer.DiscordUserID)

	require.Len(t, issues, 1)
	assert.Equal(t, 3, issues[0].Line)
	assert.Equal(t, "discord_user_id", issues[0].Column)
}
