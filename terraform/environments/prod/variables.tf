# ---- General -----------------------------------------------------------------

variable "aws_region" {
  description = "AWS region to deploy into."
  type        = string
  default     = "us-east-1"
}

variable "project" {
  description = "Project name used as a resource name prefix."
  type        = string
  default     = "sentinel"
}

variable "environment" {
  description = "Environment name."
  type        = string
  default     = "prod"
}

variable "tags" {
  description = "Extra tags merged into every resource."
  type        = map(string)
  default     = {}
}

# ---- Network -----------------------------------------------------------------

variable "vpc_cidr" {
  description = "CIDR block for the VPC."
  type        = string
  default     = "10.1.0.0/16"
}

variable "availability_zones" {
  description = "Availability zones for the two public subnets."
  type        = list(string)
  default     = ["us-east-1a", "us-east-1b"]
}

variable "public_subnet_cidrs" {
  description = "CIDR blocks for the public subnets."
  type        = list(string)
  default     = ["10.1.1.0/24", "10.1.2.0/24"]
}

variable "worker_ssh_cidr" {
  description = "Optional CIDR allowed to SSH to the worker. Empty (recommended in prod) disables inbound SSH."
  type        = string
  default     = ""
}

variable "enable_rds_security_group" {
  description = "Create an RDS security group (inbound from the worker only)."
  type        = bool
  default     = true
}

variable "rds_port" {
  description = "Port allowed from the worker to RDS."
  type        = number
  default     = 5432
}

# ---- Worker ------------------------------------------------------------------

variable "instance_type" {
  description = "EC2 instance type for the worker (prod sizing)."
  type        = string
  default     = "t3.small"
}

variable "worker_image" {
  description = "Worker container image (ECR URI or registry/repo:tag)."
  type        = string
  default     = "sentinel-worker:prod"
}

variable "ecr_registry" {
  description = "ECR registry host to authenticate against (empty to skip)."
  type        = string
  default     = ""
}

variable "key_name" {
  description = "Optional EC2 key pair for SSH."
  type        = string
  default     = ""
}

variable "root_volume_size" {
  description = "Root EBS volume size (GiB)."
  type        = number
  default     = 30
}

variable "log_retention_days" {
  description = "CloudWatch Logs retention (days). Longer retention in prod."
  type        = number
  default     = 90
}

variable "compose_version" {
  description = "Docker Compose v2 plugin version."
  type        = string
  default     = "2.29.7"
}

variable "app_url" {
  description = "Public base URL used in notifications."
  type        = string
  default     = ""
}

variable "worker_concurrency" {
  description = "Monitors checked concurrently."
  type        = number
  default     = 10
}

variable "worker_poll_interval_ms" {
  description = "Scheduler poll interval (ms)."
  type        = number
  default     = 5000
}

variable "worker_metrics_port" {
  description = "Worker Prometheus metrics port."
  type        = number
  default     = 9464
}

variable "worker_region" {
  description = "Region label recorded on checks."
  type        = string
  default     = "us-east-1"
}

variable "worker_id" {
  description = "Explicit worker ID (optional)."
  type        = string
  default     = ""
}

variable "monitor_default_timeout_ms" {
  description = "Default monitor timeout (ms)."
  type        = number
  default     = 10000
}

# ---- Sensitive runtime configuration ----------------------------------------
# In prod these are REQUIRED (no defaults) and must be supplied via
# terraform.tfvars or TF_VAR_* environment variables.

variable "database_url" {
  description = "PostgreSQL connection string for the worker."
  type        = string
  sensitive   = true
}

variable "session_secret" {
  description = "Session/secret key (base64, >= 16 chars)."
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
  description = "Optional bearer token protecting the metrics endpoint."
  type        = string
  sensitive   = true
  default     = ""
}
