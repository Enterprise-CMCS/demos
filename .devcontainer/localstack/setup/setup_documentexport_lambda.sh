#!/usr/bin/bash
set -e

echo "Deploying documentExport Lambda function..."

LOCALSTACK_ENDPOINT="http://localstack:4566"
AWS_REGION="us-east-1"
AWS_CMD="aws --endpoint-url=$LOCALSTACK_ENDPOINT --region $AWS_REGION"
LAMBDA_NAME="documentexport"
LAMBDA_DIR="/workspaces/demos/lambdas/documentExport"

cd "$LAMBDA_DIR"
if ! npm ls --depth=0 --omit=dev >/dev/null 2>&1; then
    npm ci --silent
fi

BUILD_DIR=$(mktemp -d)
trap 'rm -f "$BUILD_DIR/index.js" "$BUILD_DIR/index.js.map" "$BUILD_DIR/lambda.zip"; rmdir "$BUILD_DIR"' EXIT

esbuild index.ts \
    --bundle \
    --platform=node \
    --format=cjs \
    --target=node24 \
    --sourcemap \
    --outfile="$BUILD_DIR/index.js"
(cd "$BUILD_DIR" && zip -q lambda.zip index.js index.js.map)

QUEUE_URL=$($AWS_CMD sqs get-queue-url --queue-name document-export-queue --output text --query 'QueueUrl')
QUEUE_ARN=$($AWS_CMD sqs get-queue-attributes \
    --queue-url "$QUEUE_URL" \
    --attribute-names QueueArn \
    --output text --query 'Attributes.QueueArn')

EXISTING_MAPPINGS=$($AWS_CMD lambda list-event-source-mappings \
    --function-name "$LAMBDA_NAME" \
    --event-source-arn "$QUEUE_ARN" \
    --query 'EventSourceMappings[].UUID' \
    --output text)
for UUID in $EXISTING_MAPPINGS; do
    $AWS_CMD lambda delete-event-source-mapping --uuid "$UUID" >/dev/null
    for i in {1..15}; do
        if ! $AWS_CMD lambda get-event-source-mapping --uuid "$UUID" >/dev/null 2>&1; then
            break
        fi
        if [ "$i" -eq 15 ]; then
            echo "Timed out deleting documentExport event source mapping $UUID"
            exit 1
        fi
        sleep 1
    done
done

if $AWS_CMD lambda get-function --function-name "$LAMBDA_NAME" >/dev/null 2>&1; then
    $AWS_CMD lambda delete-function --function-name "$LAMBDA_NAME"
fi

$AWS_CMD lambda create-function \
    --function-name "$LAMBDA_NAME" \
    --runtime nodejs24.x \
    --role arn:aws:iam::000000000000:role/lambda-execution-role \
    --handler index.handler \
    --zip-file "fileb://$BUILD_DIR/lambda.zip" \
    --timeout 900 \
    --memory-size 1024 \
    --environment "Variables={AWS_REGION=$AWS_REGION,AWS_ENDPOINT_URL=$LOCALSTACK_ENDPOINT,CLEAN_BUCKET=clean-bucket,DATABASE_SECRET_ARN=database-secret,DB_SSL_MODE=disable,NODE_OPTIONS=--enable-source-maps}" >/dev/null

for i in {1..30}; do
    STATUS=$($AWS_CMD lambda get-function \
        --function-name "$LAMBDA_NAME" \
        --query 'Configuration.State' \
        --output text)
    if [ "$STATUS" = "Active" ]; then
        break
    elif [ "$STATUS" = "Failed" ] || [ "$i" -eq 30 ]; then
        echo "documentExport Lambda failed to become active: $STATUS"
        exit 1
    fi
    sleep 2
done

$AWS_CMD lambda create-event-source-mapping \
    --function-name "$LAMBDA_NAME" \
    --event-source-arn "$QUEUE_ARN" \
    --batch-size 1 \
    --enabled >/dev/null

echo "documentExport Lambda connected to document-export-queue"
