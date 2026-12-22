import javax.inject.Inject

plugins {
    id("com.android.application")
}

android {
    namespace = "app.hazecard.web"
    compileSdk {
        version = release(37)
    }
    defaultConfig {
        applicationId = "app.hazecard.web"
        minSdk = 29
        targetSdk = 37
        versionCode = 1
        versionName = "1.0"
    }
    // The download APK: not debuggable, signed with this computer's standard Android key.
    // Use your own key here before publishing to an app store.
    buildTypes {
        release {
            signingConfig = signingConfigs.getByName("debug")
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_11
        targetCompatibility = JavaVersion.VERSION_11
    }
}

// The app shows the web files from the top of the repository, so there is only one copy to edit.
abstract class CopyWebApp : DefaultTask() {
    @get:InputFiles abstract val web: ConfigurableFileCollection
    @get:Internal abstract val root: DirectoryProperty
    @get:OutputDirectory abstract val out: DirectoryProperty
    @get:Inject abstract val files: FileSystemOperations

    @TaskAction
    fun copy() {
        files.sync {
            from(root) { include("index.html", "css/**", "js/**", "presets/**") }
            into(out)
        }
    }
}

val copyWebApp = tasks.register<CopyWebApp>("copyWebApp") {
    val top = rootProject.layout.projectDirectory.dir("..")
    root.set(top)
    web.from(top.file("index.html"), top.dir("css"), top.dir("js"), top.dir("presets"))
}

androidComponents {
    onVariants { it.sources.assets?.addGeneratedSourceDirectory(copyWebApp, CopyWebApp::out) }
}
