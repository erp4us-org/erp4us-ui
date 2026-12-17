# Workspace image

After a successful main build, the [image workflow](../.github/workflows/publish-workspace-ui.yml)
builds the matching revision, checks and scans the image and publishes its digest.
Platform chooses the installed version in [images.lock](https://github.com/erp4us-org/erp4us-platform/blob/main/images.lock).
Use `erpctl status` to check the running release and service differences.

The [reviewed promotion workflow](../.github/workflows/promote-workspace-runtime.yml)
is a separate operation. A passing PR does not authorize promotion.
For installations see [updates and recovery](https://erp4us-org.github.io/docs/updates-and-backups/).
