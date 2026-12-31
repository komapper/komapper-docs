import { fileURLToPath } from 'node:url';
import { CfnOutput, Duration, Fn, RemovalPolicy, Stack, type StackProps, Validations } from 'aws-cdk-lib';
import * as acm from 'aws-cdk-lib/aws-certificatemanager';
import * as cloudfront from 'aws-cdk-lib/aws-cloudfront';
import * as origins from 'aws-cdk-lib/aws-cloudfront-origins';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as route53 from 'aws-cdk-lib/aws-route53';
import * as targets from 'aws-cdk-lib/aws-route53-targets';
import * as s3 from 'aws-cdk-lib/aws-s3';
import type { Construct } from 'constructs';

const domain = 'komapper.org';
const repository = 'komapper/komapper-docs';
// The numeric IDs never change and are never reused, unlike the names.
const repositoryId = '363874833';
const repositoryOwnerId = '81065639';

export class DocsStack extends Stack {
	constructor(scope: Construct, id: string, props?: StackProps) {
		super(scope, id, props);

		// Only CloudFront can read the files.
		const bucket = new s3.Bucket(this, 'SiteBucket', {
			blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
			encryption: s3.BucketEncryption.S3_MANAGED,
			enforceSSL: true,
			// Overwritten and deleted files can be restored for 30 days. The deploy role cannot delete old versions.
			versioned: true,
			lifecycleRules: [
				{ noncurrentVersionExpiration: Duration.days(30), expiredObjectDeleteMarker: true },
			],
			removalPolicy: RemovalPolicy.RETAIN,
		});

		const viewerRequest = new cloudfront.Function(this, 'ViewerRequest', {
			comment: 'Maps the directory URLs of the site to index.html',
			runtime: cloudfront.FunctionRuntime.JS_2_0,
			code: cloudfront.FunctionCode.fromFile({
				filePath: fileURLToPath(new URL('./viewer-request.js', import.meta.url)),
			}),
		});

		const zone = new route53.PublicHostedZone(this, 'Zone', { zoneName: domain });
		// A new zone gets other name servers, so the domain would stop working until the registrar has them.
		zone.applyRemovalPolicy(RemovalPolicy.RETAIN);

		// The other names are the subdomains of the old versions. The viewer request function redirects them.
		const domainNames = [domain, `*.${domain}`];
		const certificate = new acm.Certificate(this, 'Certificate', {
			domainName: domain,
			subjectAlternativeNames: [`*.${domain}`],
			validation: acm.CertificateValidation.fromDns(zone),
		});

		const distribution = new cloudfront.Distribution(this, 'Distribution', {
			comment: 'komapper-docs',
			domainNames,
			certificate,
			minimumProtocolVersion: cloudfront.SecurityPolicyProtocol.TLS_V1_2_2021,
			// A fallback for the root. With the LIST access, a request that reached S3 as `/` would list the bucket.
			defaultRootObject: 'index.html',
			httpVersion: cloudfront.HttpVersion.HTTP2_AND_3,
			defaultBehavior: {
				// Without the LIST access, S3 answers 403 instead of 404 for a missing file.
				origin: origins.S3BucketOrigin.withOriginAccessControl(bucket, {
					originAccessLevels: [cloudfront.AccessLevel.READ, cloudfront.AccessLevel.LIST],
				}),
				viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
				cachePolicy: cloudfront.CachePolicy.CACHING_OPTIMIZED,
				responseHeadersPolicy: cloudfront.ResponseHeadersPolicy.SECURITY_HEADERS,
				functionAssociations: [
					{ function: viewerRequest, eventType: cloudfront.FunctionEventType.VIEWER_REQUEST },
				],
			},
			errorResponses: [
				{ httpStatus: 404, responseHttpStatus: 404, responsePagePath: '/404.html', ttl: Duration.minutes(1) },
			],
		});

		Validations.of(distribution).acknowledge({
			id: 'Annotation::@aws-cdk/aws-cloudfront-origins:listBucketSecurityRisk',
			reason: 'defaultRootObject is set',
		});

		const target = route53.RecordTarget.fromAlias(new targets.CloudFrontTarget(distribution));
		// `*` does not include www, because the record of GitHub below is under www.
		for (const [id, recordName] of [['Apex', domain], ['Www', `www.${domain}`], ['Subdomains', `*.${domain}`]]) {
			new route53.ARecord(this, `${id}A`, { zone, recordName, target });
			new route53.AaaaRecord(this, `${id}Aaaa`, { zone, recordName, target });
		}
		new route53.TxtRecord(this, 'ApexTxt', {
			zone,
			values: [
				'google-site-verification=NqfSgbx31nDKrJXUSCdSMCT4mm5Z7t7HQEM_uOHdDp8',
				// Proves to Maven Central that the project owns the domain
				'OSSRH-66070',
				// The domain has no e-mail: nobody may send as it, and the MX record below refuses incoming messages.
				'v=spf1 -all',
			],
		});
		// Proves to GitHub that the komapper organization owns the domain
		new route53.TxtRecord(this, 'GitHubTxt', {
			zone,
			recordName: `_github-challenge-komapper.www.${domain}`,
			values: ['3c88bfb613'],
		});
		new route53.MxRecord(this, 'ApexMx', { zone, values: [{ priority: 0, hostName: '.' }] });

		// GitHub Actions exchanges its short-lived token for this role, so no AWS key is stored in GitHub.
		const github = new iam.OidcProviderNative(this, 'GitHub', {
			url: 'https://token.actions.githubusercontent.com',
			clientIds: ['sts.amazonaws.com'],
		});
		const deployRole = new iam.Role(this, 'DeployRole', {
			description: `Deploys the site from the main branch of ${repository}`,
			assumedBy: new iam.OpenIdConnectPrincipal(github, {
				StringEquals: {
					'token.actions.githubusercontent.com:aud': 'sts.amazonaws.com',
					'token.actions.githubusercontent.com:sub': `repo:${repository}:ref:refs/heads/main`,
					'token.actions.githubusercontent.com:repository_id': repositoryId,
					'token.actions.githubusercontent.com:repository_owner_id': repositoryOwnerId,
				},
			}),
			maxSessionDuration: Duration.hours(1),
		});
		deployRole.addToPrincipalPolicy(
			new iam.PolicyStatement({ actions: ['s3:ListBucket'], resources: [bucket.bucketArn] }),
		);
		deployRole.addToPrincipalPolicy(
			new iam.PolicyStatement({
				actions: ['s3:GetObject', 's3:PutObject', 's3:DeleteObject'],
				resources: [bucket.arnForObjects('*')],
			}),
		);
		deployRole.addToPrincipalPolicy(
			new iam.PolicyStatement({
				actions: ['cloudfront:CreateInvalidation', 'cloudfront:GetInvalidation'],
				resources: [distribution.distributionArn],
			}),
		);

		new CfnOutput(this, 'SiteUrl', { value: `https://${distribution.distributionDomainName}/` });
		new CfnOutput(this, 'NameServers', { value: Fn.join(' ', zone.hostedZoneNameServers!) });
		new CfnOutput(this, 'BucketName', { value: bucket.bucketName });
		new CfnOutput(this, 'DistributionId', { value: distribution.distributionId });
		new CfnOutput(this, 'DeployRoleArn', { value: deployRole.roleArn });
	}
}
