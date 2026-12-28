#!/usr/bin/bash
set -e

echo "📬 Setting up SQS Queues..."

LOCALSTACK_ENDPOINT="http://localstack:4566"
AWS_REGION="us-east-1"
AWS_CMD="aws --endpoint-url=$LOCALSTACK_ENDPOINT --region $AWS_REGION"

# ============================================================================
# FileProcess Queue (for S3 upload events transformed to GuardDuty format)
# ============================================================================
echo "Creating FileProcess queue"

FILEPROCESS_DLQ_URL=$($AWS_CMD sqs create-queue \
    --queue-name fileprocess-dlq \
    --attributes '{"MessageRetentionPeriod":"1209600"}' \
    --output text --query 'QueueUrl')

FILEPROCESS_DLQ_ARN=$($AWS_CMD sqs get-queue-attributes \
    --queue-url $FILEPROCESS_DLQ_URL \
    --attribute-names QueueArn \
    --output text --query 'Attributes.QueueArn')

FILEPROCESS_REDRIVE_POLICY="{\"deadLetterTargetArn\":\"$FILEPROCESS_DLQ_ARN\",\"maxReceiveCount\":\"5\"}"

# simulates GuardDuty
FILEPROCESS_QUEUE_URL=$($AWS_CMD sqs create-queue \
    --queue-name fileprocess-queue \
    --attributes "{\"RedrivePolicy\":\"$(echo $FILEPROCESS_REDRIVE_POLICY | sed 's/"/\\"/g')\",\"MessageRetentionPeriod\":\"1209600\"}" \
    --output text --query 'QueueUrl')

FILEPROCESS_QUEUE_ARN=$($AWS_CMD sqs get-queue-attributes \
    --queue-url $FILEPROCESS_QUEUE_URL \
    --attribute-names QueueArn \
    --output text --query 'Attributes.QueueArn')

# Allow EventBridge to send messages to this queue
FILEPROCESS_QUEUE_POLICY=$(cat <<EOF
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Principal": {
        "Service": "events.amazonaws.com"
      },
      "Action": "SQS:SendMessage",
      "Resource": "$FILEPROCESS_QUEUE_ARN"
    }
  ]
}
EOF
)

$AWS_CMD sqs set-queue-attributes \
    --queue-url $FILEPROCESS_QUEUE_URL \
    --attributes "{\"Policy\":\"$(echo $FILEPROCESS_QUEUE_POLICY | sed 's/"/\\"/g')\"}"

echo "✅ FileProcess queue created"
echo "   Queue ARN: $FILEPROCESS_QUEUE_ARN"
echo "   DLQ ARN: $FILEPROCESS_DLQ_ARN"

# ============================================================================
# Infected File Expiration Queue (for manual S3 lifecycle simulation)
# ============================================================================
echo "Creating Infected File Expiration queue..."

INFECTED_DLQ_URL=$($AWS_CMD sqs create-queue \
    --queue-name infected-file-expiration-dlq \
    --attributes '{"MessageRetentionPeriod":"1209600"}' \
    --output text --query 'QueueUrl')

INFECTED_DLQ_ARN=$($AWS_CMD sqs get-queue-attributes \
    --queue-url $INFECTED_DLQ_URL \
    --attribute-names QueueArn \
    --output text --query 'Attributes.QueueArn')

INFECTED_REDRIVE_POLICY="{\"deadLetterTargetArn\":\"$INFECTED_DLQ_ARN\",\"maxReceiveCount\":\"5\"}"

INFECTED_QUEUE_URL=$($AWS_CMD sqs create-queue \
    --queue-name infected-file-expiration-queue \
    --attributes "{\"RedrivePolicy\":\"$(echo $INFECTED_REDRIVE_POLICY | sed 's/"/\\"/g')\",\"MessageRetentionPeriod\":\"1209600\"}" \
    --output text --query 'QueueUrl')

INFECTED_QUEUE_ARN=$($AWS_CMD sqs get-queue-attributes \
    --queue-url $INFECTED_QUEUE_URL \
    --attribute-names QueueArn \
    --output text --query 'Attributes.QueueArn')

# Note: No queue policy needed since we manually send messages via CLI/scripts
# In production, S3 sends directly and needs appropriate permissions

echo "✅ Infected File Expiration queue created"
echo "   Queue ARN: $INFECTED_QUEUE_ARN"
echo "   DLQ ARN: $INFECTED_DLQ_ARN"
echo "   Note: Messages sent manually via delete-infected-file.sh script"

# ============================================================================
# UiPath Queue (for document understanding pipeline)
# ============================================================================
echo "Creating UiPath queue..."

UIPATH_DLQ_URL=$($AWS_CMD sqs create-queue \
    --queue-name uipath-dlq \
    --attributes '{"MessageRetentionPeriod":"1209600"}' \
    --output text --query 'QueueUrl')

UIPATH_DLQ_ARN=$($AWS_CMD sqs get-queue-attributes \
    --queue-url $UIPATH_DLQ_URL \
    --attribute-names QueueArn \
    --output text --query 'Attributes.QueueArn')

UIPATH_REDRIVE_POLICY="{\"deadLetterTargetArn\":\"$UIPATH_DLQ_ARN\",\"maxReceiveCount\":\"5\"}"

UIPATH_QUEUE_URL=$($AWS_CMD sqs create-queue \
    --queue-name uipath-queue \
    --attributes "{\"RedrivePolicy\":\"$(echo $UIPATH_REDRIVE_POLICY | sed 's/"/\\"/g')\",\"MessageRetentionPeriod\":\"1209600\"}" \
    --output text --query 'QueueUrl')

UIPATH_QUEUE_ARN=$($AWS_CMD sqs get-queue-attributes \
    --queue-url $UIPATH_QUEUE_URL \
    --attribute-names QueueArn \
    --output text --query 'Attributes.QueueArn')

echo "✅ UiPath queue created"
echo "   Queue ARN: $UIPATH_QUEUE_ARN"
echo "   DLQ ARN: $UIPATH_DLQ_ARN"

# ============================================================================
# Budget Neutrality Queue
# ============================================================================
echo "Creating Budget Neutrality queue..."

BN_DLQ_URL=$($AWS_CMD sqs create-queue \
    --queue-name budget-neutrality-dlq \
    --attributes '{"MessageRetentionPeriod":"1209600"}' \
    --output text --query 'QueueUrl')

BN_DLQ_ARN=$($AWS_CMD sqs get-queue-attributes \
    --queue-url $BN_DLQ_URL \
    --attribute-names QueueArn \
    --output text --query 'Attributes.QueueArn')

BN_REDRIVE_POLICY="{\"deadLetterTargetArn\":\"$BN_DLQ_ARN\",\"maxReceiveCount\":\"5\"}"

BN_QUEUE_URL=$($AWS_CMD sqs create-queue \
    --queue-name budget-neutrality-queue \
    --attributes "{\"RedrivePolicy\":\"$(echo $BN_REDRIVE_POLICY | sed 's/"/\\"/g')\",\"MessageRetentionPeriod\":\"1209600\"}" \
    --output text --query 'QueueUrl')

BN_QUEUE_ARN=$($AWS_CMD sqs get-queue-attributes \
    --queue-url $BN_QUEUE_URL \
    --attribute-names QueueArn \
    --output text --query 'Attributes.QueueArn')

echo "✅ Budget Neutrality queue created"
echo "   Queue ARN: $BN_QUEUE_ARN"
echo "   DLQ ARN: $BN_DLQ_ARN"

# ============================================================================
# Emailer Queue
# ============================================================================
echo "Creating Emailer queue..."

EMAILER_DLQ_URL=$($AWS_CMD sqs create-queue \
    --queue-name emailer-dlq \
    --attributes '{"MessageRetentionPeriod":"1209600"}' \
    --output text --query 'QueueUrl')

EMAILER_DLQ_ARN=$($AWS_CMD sqs get-queue-attributes \
    --queue-url $EMAILER_DLQ_URL \
    --attribute-names QueueArn \
    --output text --query 'Attributes.QueueArn')

EMAILER_REDRIVE_POLICY="{\"deadLetterTargetArn\":\"$EMAILER_DLQ_ARN\",\"maxReceiveCount\":\"5\"}"

EMAILER_QUEUE_URL=$($AWS_CMD sqs create-queue \
    --queue-name emailer-queue \
    --attributes "{\"RedrivePolicy\":\"$(echo $EMAILER_REDRIVE_POLICY | sed 's/"/\\"/g')\",\"MessageRetentionPeriod\":\"1209600\"}" \
    --output text --query 'QueueUrl')

EMAILER_QUEUE_ARN=$($AWS_CMD sqs get-queue-attributes \
    --queue-url $EMAILER_QUEUE_URL \
    --attribute-names QueueArn \
    --output text --query 'Attributes.QueueArn')

echo "✅ Emailer queue created"
echo "   Queue ARN: $EMAILER_QUEUE_ARN"
echo "   DLQ ARN: $EMAILER_DLQ_ARN"

# ============================================================================
# Document Export Queue
# ============================================================================
echo "Creating Document Export queue..."

DOCUMENT_EXPORT_DLQ_URL=$($AWS_CMD sqs create-queue \
    --queue-name document-export-dlq \
    --attributes '{"MessageRetentionPeriod":"1209600"}' \
    --output text --query 'QueueUrl')

DOCUMENT_EXPORT_DLQ_ARN=$($AWS_CMD sqs get-queue-attributes \
    --queue-url "$DOCUMENT_EXPORT_DLQ_URL" \
    --attribute-names QueueArn \
    --output text --query 'Attributes.QueueArn')

DOCUMENT_EXPORT_REDRIVE_POLICY="{\"deadLetterTargetArn\":\"$DOCUMENT_EXPORT_DLQ_ARN\",\"maxReceiveCount\":\"5\"}"

DOCUMENT_EXPORT_QUEUE_URL=$($AWS_CMD sqs create-queue \
    --queue-name document-export-queue \
    --attributes "{\"RedrivePolicy\":\"$(echo "$DOCUMENT_EXPORT_REDRIVE_POLICY" | sed 's/"/\\"/g')\",\"MessageRetentionPeriod\":\"1209600\",\"VisibilityTimeout\":\"5400\"}" \
    --output text --query 'QueueUrl')

DOCUMENT_EXPORT_QUEUE_ARN=$($AWS_CMD sqs get-queue-attributes \
    --queue-url "$DOCUMENT_EXPORT_QUEUE_URL" \
    --attribute-names QueueArn \
    --output text --query 'Attributes.QueueArn')

echo "✅ Document Export queue created"
echo "   Queue ARN: $DOCUMENT_EXPORT_QUEUE_ARN"
echo "   DLQ ARN: $DOCUMENT_EXPORT_DLQ_ARN"

echo ""
echo "✅ All SQS queues setup complete"
