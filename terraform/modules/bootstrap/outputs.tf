output "bucket_id" {
  description = "Name (ID) of the state bucket."
  value       = aws_s3_bucket.state.id
}

output "bucket_arn" {
  description = "ARN of the state bucket."
  value       = aws_s3_bucket.state.arn
}

output "bucket_region" {
  description = "Region the state bucket lives in (from the provider)."
  value       = aws_s3_bucket.state.region
}

output "dynamodb_table_name" {
  description = "Name of the state-lock table (null when not created)."
  value       = try(aws_dynamodb_table.lock[0].name, null)
}

output "dynamodb_table_arn" {
  description = "ARN of the state-lock table (null when not created)."
  value       = try(aws_dynamodb_table.lock[0].arn, null)
}
