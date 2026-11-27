{{- define "sotai.name" -}}
{{- default .Chart.Name .Values.nameOverride | trunc 63 | trimSuffix "-" }}
{{- end }}

{{- define "sotai.fullname" -}}
{{- if contains (include "sotai.name" .) .Release.Name }}
{{- .Release.Name | trunc 63 | trimSuffix "-" }}
{{- else }}
{{- printf "%s-%s" .Release.Name (include "sotai.name" .) | trunc 63 | trimSuffix "-" }}
{{- end }}
{{- end }}

{{- define "sotai.postgresName" -}}
{{- printf "%s-postgres" (include "sotai.fullname" .) | trunc 63 | trimSuffix "-" }}
{{- end }}

{{- define "sotai.redisName" -}}
{{- printf "%s-redis" (include "sotai.fullname" .) | trunc 63 | trimSuffix "-" }}
{{- end }}

{{/* Common labels. Call with a dict: root (the root context) and component. */}}
{{- define "sotai.labels" -}}
helm.sh/chart: {{ printf "%s-%s" .root.Chart.Name .root.Chart.Version | replace "+" "_" | trunc 63 | trimSuffix "-" }}
{{ include "sotai.selectorLabels" . }}
app.kubernetes.io/version: {{ .root.Chart.AppVersion | quote }}
app.kubernetes.io/managed-by: {{ .root.Release.Service }}
app.kubernetes.io/part-of: sotai
{{- end }}

{{- define "sotai.selectorLabels" -}}
app.kubernetes.io/name: {{ include "sotai.name" .root }}
app.kubernetes.io/instance: {{ .root.Release.Name }}
app.kubernetes.io/component: {{ .component }}
{{- end }}

{{/* Pod labels: the user-supplied map plus `app`, which names the component. */}}
{{- define "sotai.podLabels" -}}
{{- $app := dict "app" (printf "%s%s" (include "sotai.fullname" .root) (ternary "" (printf "-%s" .component) (eq .component "sotai"))) }}
{{- toYaml (merge $app (.root.Values.podLabels | default dict)) }}
{{- end }}

{{/* Select an immutable release digest or an explicit local build tag. */}}
{{- define "sotai.image" -}}
{{- if or (and .digest .tag) (not (or .digest .tag)) }}{{ fail (printf "%s requires exactly one of digest or tag" .name) }}{{ end -}}
{{- $repository := required (printf "%s.repository is required" .name) .repository -}}
{{- if .digest -}}
{{- if not (regexMatch "^sha256:[a-f0-9]{64}$" .digest) }}{{ fail (printf "%s.digest must be sha256: followed by 64 lowercase hex digits" .name) }}{{ end -}}
{{- printf "%s@%s" $repository .digest -}}
{{- else -}}
{{- printf "%s:%s" $repository .tag -}}
{{- end -}}
{{- end }}
