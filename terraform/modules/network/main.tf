# -----------------------------------------------------------------------------
# Network module
#
# A minimal, cost-conscious VPC for the Sentinel worker:
#   - 2 public subnets across 2 availability zones (no NAT Gateway, to avoid the
#     hourly NAT cost — the worker lives in a public subnet but its security
#     group allows egress only, and no inbound except optional SSH).
#   - Internet Gateway + public route table/associations.
#   - A dedicated worker security group and an optional RDS security group.
# -----------------------------------------------------------------------------

resource "aws_vpc" "this" {
  cidr_block           = var.vpc_cidr
  enable_dns_support   = true
  enable_dns_hostnames = true

  tags = merge(var.tags, {
    Name = "${var.name}-vpc"
  })
}

resource "aws_internet_gateway" "this" {
  vpc_id = aws_vpc.this.id

  tags = merge(var.tags, {
    Name = "${var.name}-igw"
  })
}

resource "aws_subnet" "public" {
  count = length(var.public_subnet_cidrs)

  vpc_id                  = aws_vpc.this.id
  cidr_block              = var.public_subnet_cidrs[count.index]
  availability_zone       = var.availability_zones[count.index]
  map_public_ip_on_launch = true

  tags = merge(var.tags, {
    Name = "${var.name}-public-${var.availability_zones[count.index]}"
    Tier = "public"
  })
}

resource "aws_route_table" "public" {
  vpc_id = aws_vpc.this.id

  tags = merge(var.tags, {
    Name = "${var.name}-public-rt"
  })
}

resource "aws_route" "public_internet" {
  route_table_id         = aws_route_table.public.id
  destination_cidr_block = "0.0.0.0/0"
  gateway_id             = aws_internet_gateway.this.id
}

resource "aws_route_table_association" "public" {
  count = length(aws_subnet.public)

  subnet_id      = aws_subnet.public[count.index].id
  route_table_id = aws_route_table.public.id
}

# ---- Worker security group --------------------------------------------------
# Egress allowed for image pulls / outbound probes; inbound is closed unless an
# SSH CIDR is explicitly supplied.

resource "aws_security_group" "worker" {
  name        = "${var.name}-worker"
  description = "Sentinel worker — outbound only (plus optional SSH)."
  vpc_id      = aws_vpc.this.id

  tags = merge(var.tags, {
    Name = "${var.name}-worker-sg"
  })
}

resource "aws_vpc_security_group_egress_rule" "worker_all" {
  security_group_id = aws_security_group.worker.id
  description       = "Allow all outbound traffic."
  ip_protocol       = "-1"
  cidr_ipv4         = "0.0.0.0/0"
}

resource "aws_vpc_security_group_ingress_rule" "worker_ssh" {
  count = var.worker_ssh_cidr != "" ? 1 : 0

  security_group_id = aws_security_group.worker.id
  description       = "Optional SSH access from a restricted CIDR."
  ip_protocol       = "tcp"
  from_port         = 22
  to_port           = 22
  cidr_ipv4         = var.worker_ssh_cidr
}

# ---- Optional RDS security group -------------------------------------------
# Created only when enabled; allows PostgreSQL from the worker security group.

resource "aws_security_group" "rds" {
  count = var.enable_rds_security_group ? 1 : 0

  name        = "${var.name}-rds"
  description = "RDS PostgreSQL — inbound only from the worker."
  vpc_id      = aws_vpc.this.id

  tags = merge(var.tags, {
    Name = "${var.name}-rds-sg"
  })
}

resource "aws_vpc_security_group_ingress_rule" "rds_from_worker" {
  count = var.enable_rds_security_group ? 1 : 0

  security_group_id            = aws_security_group.rds[0].id
  description                  = "PostgreSQL from the worker security group."
  ip_protocol                  = "tcp"
  from_port                    = var.rds_port
  to_port                      = var.rds_port
  referenced_security_group_id = aws_security_group.worker.id
}
