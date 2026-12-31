# Welcome to Komapper documentation contributing guide

We appreciate your interest in contributing to the Komapper documentation!
This project thrives on the support of the community, and your contributions are essential.
This document provides guidelines for those who wish to improve or expand the Komapper documentation.

The instructions here assume you're familiar with basic GitHub workflows.

## Quick start

1. Fork the komapper-docs repository on GitHub.
2. Make your changes, and [check them locally](#previewing-your-changes-locally).
3. Send a pull request (PR). If you're not yet ready for a review, create it as a draft.
4. Wait for the checks. They build the site and fail if an internal link or an anchor is broken.
5. When the PR is merged, the changes are published within a few minutes.

If you describe a feature that is not released yet, start from the `next` branch and set it as the base of your PR. These
changes are published with the next release of Komapper.

## Updating a single page

If you've just spotted something you'd like to change while using the docs, there is a shortcut for you:

1. Click **Edit page** at the bottom of the page.
2. If you don't already have an up to date fork of the project repo, 
   you are prompted to get one - click **Fork this repository and propose changes** or 
   **Update your Fork** to get an up to date version of the project to edit.
   The appropriate page in your fork is displayed in edit mode.
3. Follow the rest of the [Quick start](#quick-start) above.

## Previewing your changes locally

Install Node.js 24 or later, then run:

```bash
npm ci
npm run dev
```

Open `http://localhost:4321` in your web browser. The pages are reloaded when you change the source files.

Before you send a pull request, run `npm run build`. It fails if an internal link or an anchor is broken.
