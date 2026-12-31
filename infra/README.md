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

https://www.komapper.org/ is still served by Netlify until the name servers of the domain are changed. See
[Moving the domain from Netlify](#moving-the-domain-from-netlify).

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

## Moving the domain from Netlify

The registrar of komapper.org is XServer, and its name servers are those of Netlify DNS. Netlify serves the site until
step 5, and both sites work during the change.

1. In Netlify, open Domain management → komapper.org → DNS records, and compare them with the records in
   `lib/docs-stack.ts`. Add those that are missing, except for the ones that Netlify manages (type `NETLIFY`). The MX and
   SPF records differ on purpose, because the domain has no e-mail.

2. Review `npx cdk diff`, then run `npx cdk deploy`. **It stops at the certificate** until the next step is done.

3. In the AWS console, open Certificate Manager in `us-east-1` and select the certificate of komapper.org. Add the CNAME
   record shown there to the DNS records in Netlify. Both domain names have the same record, so add it once. If Netlify
   appends the domain to the name, enter the name without `.komapper.org`. The certificate is usually issued within
   minutes, and the deployment goes on. Route 53 has the same record, which is used for the renewals.

   If the deployment fails or is canceled, the hosted zone stays, and the next deployment creates another one with other
   name servers. Delete the old zone in the Route 53 console, and use only the latest `NameServers` output below.

4. Check the new site before the public sees it. `--connect-to` sends the requests to CloudFront:

   ```bash
   cloudfront=d3m3y70tzkxa95.cloudfront.net
   curl -sI --connect-to "::$cloudfront:" https://www.komapper.org/docs/quickstart/   # 200
   curl -sI --connect-to "::$cloudfront:" https://komapper.org/docs/                  # 301 to www.komapper.org
   curl -sI --connect-to "::$cloudfront:" https://v5-3.komapper.org/docs/             # 302 to /v5/docs/
   ```

   Then ask one of the name servers in the `NameServers` output for the records:

   ```bash
   dig @<name server> www.komapper.org A
   dig @<name server> komapper.org TXT
   ```

5. At XServer, replace the name servers of komapper.org with the four in the `NameServers` output. Other DNS servers
   notice the change within a few hours, up to two days.

To go back, set the name servers at XServer to `dns1.p06.nsone.net` to `dns4.p06.nsone.net` again. Keep the site and the
DNS zone in Netlify for that. The certificate of Netlify expires on 2027-03-31, and Netlify probably cannot renew it while
the domain is elsewhere. After that date, HTTPS may fail for a while when you go back.

## Changes to the stack

The workflow does not run `cdk deploy`. For later changes, review `npx cdk diff` before each `npx cdk deploy`.

The stack has termination protection. An account can have only one OIDC provider for GitHub, so the deployment fails
if the account already has one.
