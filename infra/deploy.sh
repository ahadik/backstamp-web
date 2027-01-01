#!/usr/bin/env bash
# Deploy backstamp.app: create or update the AWS stack, upload the site, and
# clear the CDN cache.
#
#   infra/deploy.sh          infrastructure + site
#   infra/deploy.sh site     site files only (skip the stack update)
#   infra/deploy.sh infra    infrastructure only (skip the upload)
#
# Uses the "admin" AWS profile unless AWS_PROFILE is set. Run `aws sso login
# --profile admin` first if the session has expired.
set -euo pipefail

cd "$(dirname "$0")/.."
export AWS_PROFILE="${AWS_PROFILE:-admin}"
export AWS_REGION=us-east-1 AWS_DEFAULT_REGION=us-east-1 AWS_PAGER=""
STACK=backstamp-web
DOMAIN=backstamp.app

if [[ "${1:-}" != "site" ]]; then
  ZONE=$(aws route53 list-hosted-zones-by-name --dns-name "$DOMAIN." --max-items 1 \
    --query "HostedZones[?Name=='$DOMAIN.'].Id | [0]" --output text)
  ZONE=${ZONE#/hostedzone/}
  [[ -n "$ZONE" && "$ZONE" != "None" ]] || { echo "No Route 53 hosted zone for $DOMAIN" >&2; exit 1; }
  echo "Deploying stack $STACK (hosted zone $ZONE). The first run takes 10-20 minutes."
  aws cloudformation deploy --stack-name "$STACK" --template-file infra/site.yml \
    --parameter-overrides "DomainName=$DOMAIN" "HostedZoneId=$ZONE" --no-fail-on-empty-changeset
fi

[[ "${1:-}" == "infra" ]] && { echo "Stack updated. Site files not uploaded."; exit 0; }

out() { aws cloudformation describe-stacks --stack-name "$STACK" \
  --query "Stacks[0].Outputs[?OutputKey=='$1'].OutputValue" --output text; }
BUCKET=$(out BucketName)
DIST=$(out DistributionId)

# Only the public site goes up: nothing from tools/, infra/, media/ or dotfiles.
aws s3 sync assets "s3://$BUCKET/assets" --delete --exclude ".*" --exclude "*/.*" \
  --cache-control "public, max-age=86400"
for f in favicon.ico robots.txt sitemap.xml; do
  aws s3 cp "$f" "s3://$BUCKET/$f" --cache-control "public, max-age=3600"
done
aws s3 cp index.html "s3://$BUCKET/index.html" --cache-control "public, max-age=0, must-revalidate" \
  --content-type "text/html; charset=utf-8"

aws cloudfront create-invalidation --distribution-id "$DIST" --paths "/*" \
  --query "Invalidation.Id" --output text
echo "Live at https://$DOMAIN"
