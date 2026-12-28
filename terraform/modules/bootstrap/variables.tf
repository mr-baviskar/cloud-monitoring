variable "bucket_name" {
  description = "Globally-unique S3 bucket name for Terraform remote state."
  type        = string
}

variable "dynamodb_table_name" {
  description = "Name of the DynamoDB state-lock table. Empty disables lock-table creation."
  type        = string
  default     = ""
}

variable "enable_lock_table" {
  description = "Create the DynamoDB state-lock table (requires dynamodb_table_name)."
  type        = bool
  default     = true
}

variable "force_destroy" {
  description = "Allow destroying the bucket even when it contains objects. Keep false in real environments."
  type        = bool
  default     = false
}

variable "tags" {
  description = "Additional tags applied to every resource."
  type        = map(string)
  default     = {}
}
