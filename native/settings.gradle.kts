pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}

dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}

rootProject.name = "BestNotesNative"
val iosOnly = providers.gradleProperty("bestnotes.iosOnly").orNull == "true"
include(":shared")
if (!iosOnly) {
    include(":androidApp")
}
