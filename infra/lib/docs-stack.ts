import { fileURLToPath } from 'node:url';
import { CfnOutput, Duration, RemovalPolicy, Stack, type StackProps, Validations } from 'aws-cdk-lib';
import * as cloudfront from 'aws-cdk-lib/aws-cloudfront';
import * as origins from 'aws-cdk-lib/aws-cloudfront-origins';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as s3 from 'aws-cdk-lib/aws-s3';
import type { Construct } from 'constructs';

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

		const distribution = new cloudfront.Distribution(this, 'Distribution', {
			comment: 'komapper-docs',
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
		new CfnOutput(this, 'BucketName', { value: bucket.bucketName });
		new CfnOutput(this, 'DistributionId', { value: distribution.distributionId });
		new CfnOutput(this, 'DeployRoleArn', { value: deployRole.roleArn });
	}
}
