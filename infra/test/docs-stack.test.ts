import assert from 'node:assert/strict';
import { test } from 'node:test';
import { App } from 'aws-cdk-lib';
import { Match, Template } from 'aws-cdk-lib/assertions';
import { DocsStack } from '../lib/docs-stack.ts';

const template = Template.fromStack(new DocsStack(new App(), 'Test', { env: { region: 'us-east-1' } }));

test('the bucket is private and is kept when the stack is deleted', () => {
	template.hasResource('AWS::S3::Bucket', {
		DeletionPolicy: 'Retain',
		Properties: {
			PublicAccessBlockConfiguration: {
				BlockPublicAcls: true,
				BlockPublicPolicy: true,
				IgnorePublicAcls: true,
				RestrictPublicBuckets: true,
			},
		},
	});
	template.resourceCountIs('AWS::CloudFront::OriginAccessControl', 1);
});

test('only the main branch of this repository can assume the deploy role', () => {
	template.hasResourceProperties('AWS::IAM::Role', {
		AssumeRolePolicyDocument: {
			Statement: [
				Match.objectLike({
					Action: 'sts:AssumeRoleWithWebIdentity',
					Condition: {
						StringEquals: {
							'token.actions.githubusercontent.com:aud': 'sts.amazonaws.com',
							'token.actions.githubusercontent.com:sub': 'repo:komapper/komapper-docs:ref:refs/heads/main',
						},
					},
				}),
			],
		},
	});
	template.resourceCountIs('AWS::IAM::Role', 1);
});

test('the deploy role has no wildcard permission', () => {
	for (const policy of Object.values(template.findResources('AWS::IAM::Policy'))) {
		for (const { Action, Resource } of policy.Properties.PolicyDocument.Statement) {
			assert.ok([Action].flat().every((action: string) => !action.includes('*')));
			assert.notEqual(Resource, '*');
		}
	}
});
