output "instance_id" {
  description = "ID of the worker EC2 instance."
  value       = aws_instance.worker.id
}

output "instance_arn" {
  description = "ARN of the worker EC2 instance."
  value       = aws_instance.worker.arn
}

output "public_ip" {
  description = "Public IP of the worker (empty when no public IP is associated)."
  value       = aws_instance.worker.public_ip
}

output "private_ip" {
  description = "Private IP of the worker."
  value       = aws_instance.worker.private_ip
}

output "iam_role_arn" {
  description = "ARN of the worker IAM role."
  value       = aws_iam_role.worker.arn
}

output "iam_role_name" {
  description = "Name of the worker IAM role."
  value       = aws_iam_role.worker.name
}

output "instance_profile_name" {
  description = "Name of the worker instance profile."
  value       = aws_iam_instance_profile.worker.name
}

output "log_group_name" {
  description = "CloudWatch Logs group receiving the worker container logs."
  value       = aws_cloudwatch_log_group.worker.name
}

output "log_group_arn" {
  description = "ARN of the CloudWatch Logs group."
  value       = aws_cloudwatch_log_group.worker.arn
}
