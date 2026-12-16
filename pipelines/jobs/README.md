# Jenkins Job DSL

The .groovy files in this directory are Jenkins Job DSL definitions. They describe how Jenkins pipeline jobs should be created and configured, but they do not contain the pipeline implementation itself. The pipeline’s build and deployment logic is defined separately in the Jenkinsfile referenced by each job definition.

To keep the files organized, the configurations within this jobs directory mimic the layout of the pipelines in Jenkins, however the file hierarchy is _*not*_ driving the generated Jenkins hierarchy. Technically, a configuration at the root could create a job within the Utilities path. When adding any jobs, make sure to keep things organized properly. If a new directory is added, create a \_folder.groovy within it along with a configuration to create that path.

For example:

```
folder('test')
```

The same goes for sub-directories. To create a folder within a folder, you must specify the entire path, not just the new folder:

```
folder('test/sub_directory')
```

Pipeline jobs must also explicitly declare their full path regardless of where the file lives on the file system:

```
pipelineJob('test/test-job') {
...
```

If the path to a file within this repo is `pipelines/jobs/Utilities/job.groovy`, but its definition is `pipelineJob('test/job')`, it will be created at `test/job`.
