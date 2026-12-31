# AWS infrastructure of the documentation site

An [AWS CDK](https://docs.aws.amazon.com/cdk/v2/guide/home.html) app that creates the `KomapperDocs` stack in `us-east-1`:

- **S3 bucket**: holds the built files. It is private and is kept even if the stack is deleted.
  Overwritten and deleted files can be restored for 30 days.
- **CloudFront distribution**: serves the bucket over HTTPS. A CloudFront Function (`lib/viewer-request.js`)
  reads `/docs/` from `/docs/index.html` and redirects `/docs` to `/docs/`. It also redirects the subdomains of the old
  versions, such as `v5-3.komapper.org`, to `/v5/`. This has no effect until the domain points to CloudFront.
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

1. Build the site and install the CDK **before signing in to AWS**, so that the install and build scripts of npm
   packages do not run with administrator access:

   ```bash
   (cd .. && npm ci && npm run build)
   npm ci
   ```

2. Sign in with [`aws login`](https://docs.aws.amazon.com/cli/latest/userguide/cli-configure-sign-in.html), which
   gives temporary credentials. Do not create access keys. Then check that the account is the right one:

   ```bash
   aws login
   aws sts get-caller-identity
   ```

3. Prepare the account for CDK. This is needed once for each account and region.

   ```bash
   npx cdk bootstrap aws://<ACCOUNT_ID>/us-east-1
   ```

4. Review the changes, then deploy. Creating the distribution takes several minutes.

   ```bash
   npx cdk diff
   npx cdk deploy
   ```

5. Upload the site to the bucket shown as `BucketName` in the outputs, then open `SiteUrl`.

   ```bash
   aws s3 sync ../dist s3://<BucketName>
   ```

6. Sign out with `aws logout`.

7. Save the `DeployRoleArn` output as the repository secret `AWS_DEPLOY_ROLE_ARN`, and write the bucket name, the
   distribution ID, and the URL in the `deploy` job of `.github/workflows/build.yml`.

## Deployment of the site

The `deploy` job of `.github/workflows/build.yml` uploads the site after each merge to `main`. To go back to an earlier
version, revert the change on `main`. When that takes too long, re-run the `deploy` job of an earlier run; the built
files are kept for 30 days. The next merge to `main` replaces the site again. For the same reason, do not re-run a
failed `deploy` job when a newer one has succeeded.

## Changes to the stack

The workflow does not run `cdk deploy`. For later changes, review `npx cdk diff` before each `npx cdk deploy`.

The stack has termination protection. An account can have only one OIDC provider for GitHub, so the deployment fails
if the account already has one.
