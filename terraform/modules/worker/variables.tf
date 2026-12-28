variable "name" {
  description = "Name prefix applied to worker resources."
  type        = string
}

variable "environment" {
  description = "Environment name (dev/prod), used for log streams and defaults."
  type        = string
}

variable "aws_region" {
  description = "AWS region the worker runs in (used for ECR login and logs)."
  type        = string
}

variable "image" {
  description = "Container image to run — an ECR image URI or any registry/repo:tag."
  type        = string
}

variable "ecr_registry" {
  description = "ECR registry host to authenticate against (e.g. 123.dkr.ecr.us-east-1.amazonaws.com). Empty disables ECR login and the ECR IAM policy."
  type        = string
  default     = ""
}

variable "instance_type" {
  description = "EC2 instance type for the worker."
  type        = string
  default     = "t3.micro"
}

variable "subnet_id" {
  description = "Subnet to launch the worker instance into."
  type        = string
}

variable "security_group_ids" {
  description = "Security groups attached to the worker instance."
  type        = list(string)
}

variable "key_name" {
  description = "Optional EC2 key pair name for SSH. Empty means no key."
  type        = string
  default     = ""
}

variable "associate_public_ip" {
  description = "Associate a public IP with the instance (needed for egress without a NAT Gateway)."
  type        = bool
  default     = true
}

variable "root_volume_size" {
  description = "Root EBS volume size in GiB."
  type        = number
  default     = 20
}

variable "log_group_name" {
  description = "CloudWatch Logs group name. Empty derives /sentinel/<environment>/worker."
  type        = string
  default     = ""
}

variable "log_retention_days" {
  description = "CloudWatch Logs retention in days."
  type        = number
  default     = 14
}

variable "compose_version" {
  description = "Docker Compose v2 plugin version installed on the instance."
  type        = string
  default     = "2.29.7"
}

variable "tags" {
  description = "Additional tags applied to every resource."
  type        = map(string)
  default     = {}
}

# ---- Sensitive runtime configuration ---------------------------------------

variable "database_url" {
  description = "PostgreSQL connection string for the worker."
  type        = string
  sensitive   = true
}

variable "session_secret" {
  description = "Session/secret key used to sign sessions and decrypt channel configs."
  type        = string
  sensitive   = true
}

variable "encryption_key" {
  description = "Optional dedicated AES-256-GCM key for channel configs."
  type        = string
  sensitive   = true
  default     = ""
}

variable "metrics_token" {
  description = "Optional bearer token protecting the worker metrics endpoint."
  type        = string
  sensitive   = true
  default     = ""
}

# ---- Non-sensitive runtime configuration -----------------------------------

variable "node_env" {
  description = "NODE_ENV for the worker process."
  type        = string
  default     = "production"
}

variable "app_url" {
  description = "Public base URL used to build links in notifications."
  type        = string
  default     = ""
}

variable "worker_concurrency" {
  description = "Number of monitors checked concurrently."
  type        = number
  default     = 5
}

variable "worker_poll_interval_ms" {
  description = "How often the scheduler looks for due monitors (ms)."
  type        = number
  default     = 5000
}

variable "worker_metrics_port" {
  description = "Port the worker exposes Prometheus metrics on."
  type        = number
  default     = 9464
}

variable "worker_region" {
  description = "Region label recorded on every check produced by this worker."
  type        = string
  default     = ""
}

variable "worker_id" {
  description = "Optional explicit worker ID (defaults to worker-<pid> at runtime)."
  type        = string
  default     = ""
}

variable "monitor_default_timeout_ms" {
  description = "Default per-request timeout when creating monitors (ms)."
  type        = number
  default     = 10000
}
