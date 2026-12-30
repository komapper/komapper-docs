# AWS infrastructure of the documentation site

An [AWS CDK](https://docs.aws.amazon.com/cdk/v2/guide/home.html) app that creates the `KomapperDocs` stack in `us-east-1`:

- **S3 bucket**: holds the built files. It is private and is kept even if the stack is deleted.
- **CloudFront distribution**: serves the bucket over HTTPS. A CloudFront Function (`lib/viewer-request.js`)
  reads `/docs/` from `/docs/index.html` and redirects `/docs` to `/docs/`.
- **IAM role for GitHub Actions**: can update the bucket and the CloudFront cache, only from the `main` branch.
  It uses OIDC, so no AWS key is stored in GitHub.

https://www.komapper.org/ is still served by Netlify. The domain is not part of this stack yet.

## Commands

```bash
cd infra
npm ci
npm run typecheck
npm test
npx cdk synth   # Generate the CloudFormation template without an AWS account
```

## First deployment

Use an AWS account dedicated to the site, and a user or role with administrator access to it.

1. Sign in with the [AWS CLI](https://docs.aws.amazon.com/cli/latest/userguide/cli-chap-authentication.html), then
   check that the account is the right one:

   ```bash
   aws sts get-caller-identity
   ```

2. Prepare the account for CDK. This is needed once for each account and region.

   ```bash
   npx cdk bootstrap aws://<ACCOUNT_ID>/us-east-1
   ```

3. Review the changes, then deploy. Creating the distribution takes several minutes.

   ```bash
   npx cdk diff
   npx cdk deploy
   ```

4. Upload the site to the bucket shown as `BucketName` in the outputs, then open `SiteUrl`.

   ```bash
   (cd .. && npm ci && npm run build)
   aws s3 sync ../dist s3://<BucketName>
   ```

For later changes, review `npx cdk diff` before each `npx cdk deploy`.

The stack has termination protection. An account can have only one OIDC provider for GitHub, so the deployment fails
if the account already has one.
