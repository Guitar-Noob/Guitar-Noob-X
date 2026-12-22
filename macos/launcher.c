// Keep the native bundle executable as the foreground application.
#include <dlfcn.h>
#include <limits.h>
#include <mach-o/dyld.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>

static char *resource(const char *name) {
    char cwd[PATH_MAX];
    char *path = NULL;
    if (!getcwd(cwd, sizeof(cwd)) || asprintf(&path, "%s/%s", cwd, name) < 0) exit(1);
    return path;
}

int main(int argc, char **argv) {
    char path[PATH_MAX], executable[PATH_MAX];
    uint32_t len = sizeof(path);
    if (_NSGetExecutablePath(executable, &len) || !realpath(executable, path)) return 1;
    *strrchr(path, '/') = 0;
    if (chdir(path) || chdir("../Resources")) return 1;
    setenv("PYTHONHOME", resource("python"), 1);
    setenv("PYTHONPATH", resource("site"), 1);
    setenv("PYTHONNOUSERSITE", "1", 1);
    setenv("PYTHONDONTWRITEBYTECODE", "1", 1);
    setenv("QT_PLUGIN_PATH", resource("site/PySide6/Qt/plugins"), 1);
    const char *web = "site/PySide6/Qt/lib/QtWebEngineCore.framework/Versions/A";
    if (chdir(web)) return 1;
    setenv("QTWEBENGINEPROCESS_PATH", resource("Helpers/QtWebEngineProcess.app/Contents/MacOS/QtWebEngineProcess"), 1);
    setenv("QTWEBENGINE_RESOURCES_PATH", resource("Resources"), 1);
    setenv("QTWEBENGINE_LOCALES_PATH", resource("Resources/qtwebengine_locales"), 1);
    if (chdir(path) || chdir("../Resources")) return 1;
    void *python = dlopen(resource("python/lib/libpython3.12.dylib"), RTLD_NOW | RTLD_GLOBAL);
    if (!python) { fprintf(stderr, "%s\n", dlerror()); return 1; }
    int (*run)(int, char **) = dlsym(python, "Py_BytesMain");
    char **args = calloc(argc + 2, sizeof(char *));
    if (!run || !args) return 1;
    args[0] = argv[0];
    args[1] = resource("main.py");
    for (int i = 1; i < argc; i++) args[i+1] = argv[i];
    return run(argc + 1, args);
}
