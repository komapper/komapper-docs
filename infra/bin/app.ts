import { App } from 'aws-cdk-lib';
import { DocsStack } from '../lib/docs-stack.ts';

const app = new App();

new DocsStack(app, 'KomapperDocs', {
	description: 'Hosting of https://www.komapper.org/',
	// CloudFront accepts only the certificates of us-east-1, so everything lives in that region.
	env: { account: process.env.CDK_DEFAULT_ACCOUNT, region: 'us-east-1' },
	// The site has to survive an accidental `cdk destroy`.
	terminationProtection: true,
	tags: { project: 'komapper-docs' },
});
