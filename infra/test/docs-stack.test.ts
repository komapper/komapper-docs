import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { App } from 'aws-cdk-lib';
import { Template } from 'aws-cdk-lib/assertions';
import { DocsStack } from '../lib/docs-stack.ts';

// The feature flags in cdk.json change the template, so the tests use the same ones as `cdk deploy`.
const { context } = JSON.parse(readFileSync(new URL('../cdk.json', import.meta.url), 'utf8'));
const template = Template.fromStack(new DocsStack(new App({ context }), 'Test', { env: { region: 'us-east-1' } }));

// The security settings are compared as a whole, so that any added permission fails a test.
function only(type: string) {
	const entries = Object.entries(template.findResources(type));
	assert.equal(entries.length, 1, `${type}: ${entries.length} resources`);
	const [id, resource] = entries[0];
	return { id, resource, properties: resource.Properties };
}

const bucket = only('AWS::S3::Bucket');
const distribution = only('AWS::CloudFront::Distribution');
const role = only('AWS::IAM::Role');

const bucketArn = { 'Fn::GetAtt': [bucket.id, 'Arn'] };
const objectsArn = { 'Fn::Join': ['', [bucketArn, '/*']] };
const distributionArn = {
	'Fn::Join': [
		'',
		['arn:', { Ref: 'AWS::Partition' }, ':cloudfront::', { Ref: 'AWS::AccountId' }, ':distribution/', { Ref: distribution.id }],
	],
};

test('the bucket is private, versioned, and kept when the stack is deleted', () => {
	assert.equal(bucket.resource.DeletionPolicy, 'Retain');
	assert.deepEqual(bucket.properties.PublicAccessBlockConfiguration, {
		BlockPublicAcls: true,
		BlockPublicPolicy: true,
		IgnorePublicAcls: true,
		RestrictPublicBuckets: true,
	});
	assert.deepEqual(bucket.properties.VersioningConfiguration, { Status: 'Enabled' });
});

test('only this distribution can read the bucket, and only over TLS', () => {
	assert.deepEqual(only('AWS::S3::BucketPolicy').properties.PolicyDocument.Statement, [
		{
			Action: 's3:*',
			Condition: { Bool: { 'aws:SecureTransport': 'false' } },
			Effect: 'Deny',
			Principal: { AWS: '*' },
			Resource: [bucketArn, objectsArn],
		},
		{
			Action: ['s3:GetObject', 's3:ListBucket'],
			Condition: { StringEquals: { 'AWS:SourceArn': distributionArn } },
			Effect: 'Allow',
			Principal: { Service: 'cloudfront.amazonaws.com' },
			Resource: [bucketArn, objectsArn],
		},
	]);
});

test('the distribution uses HTTPS, the security headers, and the viewer request function', () => {
	const config = distribution.properties.DistributionConfig;
	const behavior = config.DefaultCacheBehavior;
	assert.equal(config.DefaultRootObject, 'index.html');
	assert.equal(config.CacheBehaviors, undefined);
	assert.equal(behavior.ViewerProtocolPolicy, 'redirect-to-https');
	// The AWS managed policy `SecurityHeadersPolicy`
	assert.equal(behavior.ResponseHeadersPolicyId, '67f7725c-6f97-4210-82d7-5512b31e9d03');
	assert.deepEqual(behavior.FunctionAssociations, [
		{
			EventType: 'viewer-request',
			FunctionARN: { 'Fn::GetAtt': [only('AWS::CloudFront::Function').id, 'FunctionARN'] },
		},
	]);
	assert.deepEqual(config.Origins.map((origin: any) => origin.OriginAccessControlId), [
		{ 'Fn::GetAtt': [only('AWS::CloudFront::OriginAccessControl').id, 'Id'] },
	]);
});

test('only the main branch of this repository can assume the deploy role', () => {
	assert.deepEqual(role.properties.AssumeRolePolicyDocument.Statement, [
		{
			Action: 'sts:AssumeRoleWithWebIdentity',
			Condition: {
				StringEquals: {
					'token.actions.githubusercontent.com:aud': 'sts.amazonaws.com',
					'token.actions.githubusercontent.com:sub': 'repo:komapper/komapper-docs:ref:refs/heads/main',
					'token.actions.githubusercontent.com:repository_id': '363874833',
					'token.actions.githubusercontent.com:repository_owner_id': '81065639',
				},
			},
			Effect: 'Allow',
			Principal: { Federated: { Ref: only('AWS::IAM::OIDCProvider').id } },
		},
	]);
});

test('the deploy role can only update the files and the cache', () => {
	assert.equal(role.properties.ManagedPolicyArns, undefined);
	assert.equal(role.properties.Policies, undefined);
	template.resourceCountIs('AWS::IAM::ManagedPolicy', 0);
	const policy = only('AWS::IAM::Policy').properties;
	assert.deepEqual(policy.Roles, [{ Ref: role.id }]);
	assert.deepEqual(policy.PolicyDocument.Statement, [
		{ Action: 's3:ListBucket', Effect: 'Allow', Resource: bucketArn },
		{ Action: ['s3:DeleteObject', 's3:GetObject', 's3:PutObject'], Effect: 'Allow', Resource: objectsArn },
		{
			Action: ['cloudfront:CreateInvalidation', 'cloudfront:GetInvalidation'],
			Effect: 'Allow',
			Resource: distributionArn,
		},
	]);
});

test('the zone serves the site at the domain and all subdomains, and keeps the other records', () => {
	const zone = only('AWS::Route53::HostedZone');
	assert.equal(zone.resource.DeletionPolicy, 'Retain');
	const certificate = only('AWS::CertificateManager::Certificate');
	const names = ['komapper.org', '*.komapper.org'];
	assert.deepEqual([certificate.properties.DomainName, ...certificate.properties.SubjectAlternativeNames], names);
	const config = distribution.properties.DistributionConfig;
	assert.deepEqual(config.Aliases, names);
	assert.deepEqual(config.ViewerCertificate, {
		AcmCertificateArn: { Ref: certificate.id },
		MinimumProtocolVersion: 'TLSv1.2_2021',
		SslSupportMethod: 'sni-only',
	});

	const records = Object.values(template.findResources('AWS::Route53::RecordSet')).map(({ Properties }) => Properties);
	assert.ok(records.every(({ HostedZoneId }) => HostedZoneId.Ref === zone.id));
	const aliases = records.filter(({ AliasTarget }) => AliasTarget);
	assert.ok(aliases.every((r) => r.AliasTarget.DNSName['Fn::GetAtt'][0] === distribution.id));
	assert.deepEqual(
		aliases.map(({ Name, Type }) => `${Name} ${Type}`).sort(),
		[...names, 'www.komapper.org'].flatMap((name) => [`${name}. A`, `${name}. AAAA`]).sort(),
	);
	assert.deepEqual(
		records.filter(({ AliasTarget }) => !AliasTarget).map(({ Name, Type }) => `${Name} ${Type}`).sort(),
		['_github-challenge-komapper.www.komapper.org. TXT', 'komapper.org. MX', 'komapper.org. TXT'],
	);
});
