package gorm

import (
	"context"
	"fmt"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/potibm/crewapparat/internal/app/domain"
	"github.com/potibm/crewapparat/internal/app/repository"
)

const whereOrganizerID = "organizer_id = ?"

type calendarTokenRepository struct {
	db *gorm.DB
}

func (s *Store) NewCalendarTokenRepository() repository.CalendarTokenRepository {
	return NewCalendarTokenRepository(s.db)
}

func NewCalendarTokenRepository(db *gorm.DB) repository.CalendarTokenRepository {
	return &calendarTokenRepository{db: db}
}

func (r *calendarTokenRepository) Replace(ctx context.Context, token *domain.CalendarToken) error {
	row := fromDomainCalendarToken(token)

	err := r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Where(whereOrganizerID, row.OrganizerID).Delete(&dbCalendarToken{}).Error; err != nil {
			return err
		}

		return tx.Create(row).Error
	})
	if err != nil {
		return fmt.Errorf("failed to replace calendar token: %w", err)
	}

	token.CreatedAt = row.CreatedAt

	return nil
}

func (r *calendarTokenRepository) GetByOrganizerID(
	ctx context.Context,
	organizerID uuid.UUID,
) (*domain.CalendarToken, error) {
	var row dbCalendarToken
	if err := r.db.WithContext(ctx).Where(whereOrganizerID, organizerID).First(&row).Error; err != nil {
		return nil, err
	}

	return toDomainCalendarToken(&row), nil
}

func (r *calendarTokenRepository) GetByHash(ctx context.Context, tokenHash string) (*domain.CalendarToken, error) {
	var row dbCalendarToken
	if err := r.db.WithContext(ctx).Where("token_hash = ?", tokenHash).First(&row).Error; err != nil {
		return nil, err
	}

	return toDomainCalendarToken(&row), nil
}

func (r *calendarTokenRepository) Delete(ctx context.Context, organizerID uuid.UUID) error {
	err := r.db.WithContext(ctx).Where(whereOrganizerID, organizerID).Delete(&dbCalendarToken{}).Error
	if err != nil {
		return fmt.Errorf("failed to delete calendar token: %w", err)
	}

	return nil
}

func (r *calendarTokenRepository) TouchLastUsed(ctx context.Context, organizerID uuid.UUID, at time.Time) error {
	err := r.db.WithContext(ctx).
		Model(&dbCalendarToken{}).
		Where(whereOrganizerID, organizerID).
		Update("last_used_at", at).Error
	if err != nil {
		return fmt.Errorf("failed to update calendar token usage: %w", err)
	}

	return nil
}
