def call(String scriptFile, String jobName) {
    echo "running pipeline name script"

    String normalizedPath = scriptFile.replace('\\', '/')
    String marker = '/jobs/'
    int markerIndex = normalizedPath.lastIndexOf(marker)

    if (markerIndex < 0) {
        throw new IllegalArgumentException(
            "Job DSL script must be located beneath '${marker}': ${scriptFile}"
        )
    }

    String relativePath =
        normalizedPath.substring(markerIndex + marker.length())

    int lastSlash = relativePath.lastIndexOf('/')
    String folderPath =
        lastSlash >= 0 ? relativePath.substring(0, lastSlash) : ''

    return folderPath ? "${folderPath}/${jobName}" : jobName
}

def call() {
  echo "this is a test"
}
