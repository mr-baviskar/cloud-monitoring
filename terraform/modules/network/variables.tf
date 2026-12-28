variable "name" {
  description = "Name prefix applied to every network resource."
  type        = string
}

variable "vpc_cidr" {
  description = "CIDR block for the VPC."
  type        = string
  default     = "10.0.0.0/16"
}

variable "availability_zones" {
  description = "Availability zones the public subnets are spread across (at least two)."
  type        = list(string)
  default     = ["us-east-1a", "us-east-1b"]

  validation {
    condition     = length(var.availability_zones) >= 2
    error_message = "At least two availability zones are required for the two public subnets."
  }
}

variable "public_subnet_cidrs" {
  description = "CIDR blocks for the public subnets (same count as availability_zones)."
  type        = list(string)
  default     = ["10.0.1.0/24", "10.0.2.0/24"]

  validation {
    condition     = length(var.public_subnet_cidrs) >= 2
    error_message = "Provide at least two public subnet CIDR blocks."
  }
}

variable "worker_ssh_cidr" {
  description = "Optional CIDR allowed to SSH into the worker instance. An empty string disables all inbound SSH (recommended)."
  type        = string
  default     = ""
}

variable "enable_rds_security_group" {
  description = "When true, create a security group for an RDS PostgreSQL instance that only accepts traffic from the worker."
  type        = bool
  default     = false
}

variable "rds_port" {
  description = "Port the RDS security group allows inbound from the worker security group."
  type        = number
  default     = 5432
}

variable "tags" {
  description = "Additional tags applied to every resource."
  type        = map(string)
  default     = {}
}
