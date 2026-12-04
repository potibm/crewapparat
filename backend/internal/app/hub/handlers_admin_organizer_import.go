package hub

import (
	"errors"
	"log/slog"
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"

	"github.com/potibm/crewapparat/internal/app/organizerimport"
)

// maxOrganizerImportSize caps the uploaded CSV; a crew list is a few KB.
const maxOrganizerImportSize = 2 << 20

// ImportOrganizers creates organizers from an uploaded CSV file (multipart
// field "file"), see package organizerimport. An invalid file is answered with
// 422 and the list of issues; nothing is written in that case. With
// dry_run=true the result is computed without writing anything.
func (s *Server) ImportOrganizers(c *gin.Context) {
	userID, _ := c.Get("userID")

	uid, _ := userID.(string)
	if !s.isAdmin(c, uid) {
		respondWithForbiddenProblem(c, "Only admins can import organizers")

		return
	}

	fileHeader, err := c.FormFile("file")
	if err != nil {
		respondWithBadRequestProblem(c, "Missing CSV file in form field \"file\"")

		return
	}

	if fileHeader.Size > maxOrganizerImportSize {
		respondWithProblem(
			c,
			http.StatusRequestEntityTooLarge,
			"Payload Too Large",
			"The CSV file must not exceed 2 MB",
		)

		return
	}

	file, err := fileHeader.Open()
	if err != nil {
		respondWithInternalServerProblem(c, "Failed to open uploaded file: "+err.Error())

		return
	}
	defer file.Close()

	dryRun, _ := strconv.ParseBool(c.DefaultPostForm("dry_run", c.Query("dry_run")))

	result, err := organizerimport.Import(c.Request.Context(), s.organizerRepo, file, dryRun)
	if err != nil {
		if errors.Is(err, organizerimport.ErrUnreadable) {
			respondWithBadRequestProblem(c, err.Error())

			return
		}

		respondWithInternalServerProblem(c, "Failed to import organizers: "+err.Error())

		return
	}

	if result.Rejected() {
		c.JSON(http.StatusUnprocessableEntity, result)

		return
	}

	if !dryRun {
		slog.Info("Import Organizers: finished",
			"created", result.Created,
			"skipped", result.Skipped,
			"failed", result.Failed,
		)
	}

	c.JSON(http.StatusOK, result)
}
