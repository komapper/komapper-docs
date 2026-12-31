# AWS infrastructure of the documentation site

An [AWS CDK](https://docs.aws.amazon.com/cdk/v2/guide/home.html) app that creates the `KomapperDocs` stack in `us-east-1`:

- **S3 bucket**: holds the built files. It is private and is kept even if the stack is deleted.
  Overwritten and deleted files can be restored for 30 days.
- **CloudFront distribution**: serves the bucket over HTTPS. A CloudFront Function (`lib/viewer-request.js`)
  reads `/docs/` from `/docs/index.html` and redirects `/docs` to `/docs/`. It also redirects `komapper.org`
  and the other subdomains to www.komapper.org. Those of the old versions, such as `v5-3.komapper.org`, lead to `/v5/`.
- **Route 53 hosted zone and certificate**: the DNS records of komapper.org, and an ACM certificate for it and its
  subdomains. The zone is kept even if the stack is deleted.
- **IAM role for GitHub Actions**: can update the bucket and the CloudFront cache, only from the `main` branch.
  It uses OIDC, so no AWS key is stored in GitHub.

The registrar of komapper.org is XServer. Its name servers there are the four in the `NameServers` output. If the hosted
zone is created again, they change and must be updated at XServer.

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

4. Review the changes, then deploy. Creating the distribution takes several minutes. The deployment waits
   at the certificate until the name servers of the new hosted zone, shown in the Route 53 console, are set at XServer.
   If the deployment fails or is canceled, the hosted zone stays, and the next one creates another zone with other name
   servers. Delete the old zone in the Route 53 console, and use only the name servers of the latest one.

   ```bash
   npx cdk diff
   npx cdk deploy
   ```

5. Upload the site to the bucket shown as `BucketName` in the outputs, then open `SiteUrl`.

   ```bash
   aws s3 sync ../dist s3://<BucketName>
   ```

6. Sign out with `aws logout`.

7. Save the `DeployRoleArn` output as the repository secret `AWS_DEPLOY_ROLE_ARN`, and write the bucket name and
   the distribution ID in the `deploy` job of `.github/workflows/build.yml`.

## Deployment of the site

The `deploy` job of `.github/workflows/build.yml` uploads the site after each merge to `main`. To go back to an earlier
version, revert the change on `main`. When that takes too long, re-run the `deploy` job of an earlier run; the built
files are kept for 30 days. The next merge to `main` replaces the site again. For the same reason, do not re-run a
failed `deploy` job when a newer one has succeeded.

## Going back to Netlify

Netlify served the site until 2026-12-31. Its site and DNS zone are kept for a while, together with the version branches,
because Netlify builds https://www.komapper.org/ from `v8.0`. Do not delete these branches while going back is possible.

1. At XServer, set the name servers to `dns1.p06.nsone.net` to `dns4.p06.nsone.net`. The change takes up to two days to
   reach everyone.
2. In `.github/workflows/build.yml`, set `SITE_URL` to https://d3m3y70tzkxa95.cloudfront.net. Otherwise, the last check of
   the `deploy` job fails, because it reaches Netlify.
3. Until the site is on AWS again, changes for readers must go to the `v8.0` branch, which is built with Hugo. Merging to
   `main` does not publish them.

The certificate of Netlify expires on 2027-03-31, and Netlify probably cannot renew it while the domain is elsewhere. After
that date, visitors may not be able to open the site until Netlify gets a new certificate. Browsers do not let them skip
the warning, because the site sends HSTS.

## Changes to the stack

The workflow does not run `cdk deploy`. For later changes, review `npx cdk diff` before each `npx cdk deploy`.

The stack has termination protection. An account can have only one OIDC provider for GitHub, so the deployment fails
if the account already has one.
