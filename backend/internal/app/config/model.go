//nolint:lll // struct tags can get long and it's more readable to keep them in one line
package config

type SentryConfig struct {
	DSN                     string  `json:"dsn"                        mapstructure:"dsn"                        validate:"omitempty,url"`
	TraceSampleRate         float64 `json:"trace_sample_rate"          mapstructure:"trace_sample_rate"          validate:"omitempty,gte=0,lte=1"`
	ReplaySessionSampleRate float64 `json:"replay_session_sample_rate" mapstructure:"replay_session_sample_rate" validate:"omitempty,gte=0,lte=1"`
	ReplayErrorSampleRate   float64 `json:"replay_error_sample_rate"   mapstructure:"replay_error_sample_rate"   validate:"omitempty,gte=0,lte=1"`
	Environment             string  `json:"environment"                mapstructure:"environment"                validate:"required"`
	Version                 string  `json:"version"                    mapstructure:"version"                    validate:"required"`
}

type AppConfig struct {
	Version string `mapstructure:"version"`

	GinMode     string `mapstructure:"gin_mode" validate:"required,oneof=debug release test"`
	Environment string `mapstructure:"env"      validate:"required,oneof=development staging production test"`

	LogLevel  string `mapstructure:"log_level"  validate:"required,oneof=debug info warn error"`
	LogFormat string `mapstructure:"log_format" validate:"required,oneof=json text"`

	DbFilename         string                 `mapstructure:"db_filename"         validate:"required"`
	FrontendURL        string                 `mapstructure:"frontend_url"        validate:"required,http_url"`
	EventName          string                 `mapstructure:"event_name"          validate:"omitempty"`
	CorsAllowOrigins   CorsAllowOriginsConfig `mapstructure:"cors_allow_origins"  validate:"dive,required"`
	EnvironmentMessage string                 `mapstructure:"environment_message"`
	RedisURL           RedisURL               `mapstructure:"redis_url"           validate:"omitempty,url"`

	// EmbedAllowedOrigins lists the origins (scheme://host[:port]) that may
	// show the /embed/* pages in an iframe, e.g. a gethomepage dashboard.
	// Empty means embedding is disabled.
	EmbedAllowedOrigins []string `mapstructure:"embed_allowed_origins" validate:"dive,required"`

	OtelEndpoint string `mapstructure:"otel_endpoint" validate:"omitempty"`

	Port int `mapstructure:"port" validate:"required,gt=0,lte=65535"`
}

// FormConfig holds the selectable options used by the organizer and
// participation forms.
type FormConfig struct {
	PronounOptions    []string `json:"pronoun_options"     mapstructure:"pronoun_options"`
	LanguageOptions   []string `json:"language_options"    mapstructure:"language_options"`
	TShirtSizeOptions []string `json:"tshirt_size_options" mapstructure:"tshirt_size_options"`
}

type CorsAllowOriginsConfig []string

type DateFormatOptionsConfig map[string]any

type DateFormatConfig struct {
	Locale  string                  `json:"locale"  mapstructure:"locale"  validate:"required"`
	Options DateFormatOptionsConfig `json:"options" mapstructure:"options"`
}

type FormatConfig struct {
	Date DateFormatConfig `json:"date" mapstructure:"date"`
}

// ShiftConfig describes the shift grid. Start is the ISO 8601 timestamp of
// block 0; BlockCount is the total number of half-hour blocks.
type ShiftConfig struct {
	Start      string `json:"start"       mapstructure:"start"       validate:"omitempty,datetime=2006-01-02T15:04:05Z07:00"`
	BlockCount int    `json:"block_count" mapstructure:"block_count" validate:"omitempty,gte=0"`
}

//nolint:lll // struct tags can get long and it's more readable to keep them in one line
type AuthConfig struct {
	Type             string   `json:"type"      mapstructure:"type"               validate:"required,oneof=oidc"`
	Name             string   `json:"name"      mapstructure:"name"               validate:"required"`
	AuthorityURL     string   `json:"authority" mapstructure:"authority"          validate:"required,url"`
	ClientID         string   `json:"client_id" mapstructure:"client_id"          validate:"required"`
	SkipTLSVerify    bool     `json:"-"         mapstructure:"skip_tls_verify"`
	OidcAdminGroup   string   `json:"-"         mapstructure:"oidc_admin_group"`
	ProxyAdmins      []string `json:"-"         mapstructure:"proxy_admins"`
	HeaderUserSub    string   `json:"-"         mapstructure:"header_user_sub"`
	HeaderUserGroups string   `json:"-"         mapstructure:"header_user_groups"`
}

type MailerConfig struct {
	DSN               string   `mapstructure:"dsn"              validate:"required"`
	FromEmail         string   `mapstructure:"from"             validate:"email"`
	MailSubjectPrefix string   `mapstructure:"subject_prefix"   validate:"required"`
	FrontendURL       string   `mapstructure:"frontend_url"     validate:"required,http_url"`
	AdminRecipients   []string `mapstructure:"admin_recipients" validate:"dive,email"`
}

type Config struct {
	App    AppConfig     `mapstructure:"app"`
	Sentry SentryConfig  `mapstructure:"sentry"`
	Format FormatConfig  `mapstructure:"format"`
	Event  EventConfig   `mapstructure:"event"`
	Form   FormConfig    `mapstructure:"form"`
	Auth   *AuthConfig   `mapstructure:"auth"   validate:"omitempty"`
	Mailer *MailerConfig `mapstructure:"mailer" validate:"omitempty"`
}

// EventConfig groups the time- and event-related settings.
type EventConfig struct {
	Shift          ShiftConfig     `json:"shift"           mapstructure:"shift"`
	TShirtDeadline string          `json:"tshirt_deadline" mapstructure:"tshirt_deadline" validate:"omitempty,datetime=2006-01-02T15:04:05Z07:00"`
	Timetable      TimetableConfig `json:"timetable"       mapstructure:"timetable"`
}

type TimetableConfig struct {
	Enabled       bool   `mapstructure:"enabled"`
	StreamName    string `mapstructure:"stream_name"`
	ConsumerGroup string `mapstructure:"consumer_group"`
	ConsumerName  string `mapstructure:"consumer_name"`
}
