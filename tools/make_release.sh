#!/bin/bash

SCRIPT_DIR=$(dirname "$(readlink -f "$0")")
PARENT_FOLDER_PATH=$(dirname "$SCRIPT_DIR")
PLUGINNAME=$(basename "$PARENT_FOLDER_PATH")

if [ ! "$#" -eq 1 ]; then
    echo "Usage $0 <release>"
    exit 1
fi

INIT_PWD=$PWD
if [ ! "$PARENT_FOLDER_PATH" = "$INIT_PWD" ]; then
    cd $PARENT_FOLDER_PATH
fi

# Refuse to package if there are uncommitted changes: git checkout-index
# only dumps the git index, so anything not committed would silently be
# left out of the tarball.
if [ -n "$(git status --porcelain)" ]; then
    echo "There are uncommitted changes in the working tree."
    git status
    echo "Commit (or stash) them before packaging."
    exit 1
fi

# Refuse to package if there are local commits not pushed to origin: the
# resulting package would not match what is available in the repository.
CURRENT_BRANCH=$(git rev-parse --abbrev-ref HEAD)
git fetch origin "$CURRENT_BRANCH" --quiet 2>/dev/null

if git rev-parse --verify "origin/$CURRENT_BRANCH" >/dev/null 2>&1; then
    UNPUSHED_COMMITS=$(git rev-list "origin/$CURRENT_BRANCH..HEAD" --oneline)
    if [ -n "$UNPUSHED_COMMITS" ]; then
        echo "There are commits on '$CURRENT_BRANCH' not pushed to origin:"
        echo "$UNPUSHED_COMMITS"
        echo "Push them before packaging so the release matches the repository."
        exit 1
    fi
else
    echo "Branch '$CURRENT_BRANCH' has no upstream tracking branch on origin."
    echo "Push it before packaging so the release can be verified against the repository."
    exit 1
fi

# Check core file
if [ ! -f setup.php ]; then
    echo "setup.php not found"
    exit 1
fi

# Check if the version is in the setup.php file
RELEASE=$1
SEMVER_REGEX="^(0|[1-9][0-9]*)\\.(0|[1-9][0-9]*)\\.(0|[1-9][0-9]*)(\\-[0-9A-Za-z-]+(\\.[0-9A-Za-z-]+)*)?(\\+[0-9A-Za-z-]+(\\.[0-9A-Za-z-]+)*)?$"
if grep --quiet "'$RELEASE'" setup.php; then
    if [[ $RELEASE =~ $SEMVER_REGEX ]]; then
        echo "$RELEASE found in setup.php"
    else
        echo "Version $RELEASE does not match the semantic versioning format"
        exit 1
    fi
else
    echo "$RELEASE has not been found in setup.php"
    exit 1
fi

# Download dependencies if necessary
if [ -f $PARENT_FOLDER_PATH"/composer.json" ]; then
    INSTALL_COMPOSER=0
    MOVE_TO_PUBLIC=0

    if [ ! -d "$PARENT_FOLDER_PATH/vendor" ]; then
        if [ -d "$PARENT_FOLDER_PATH/public" ] && [ -d "$PARENT_FOLDER_PATH/public/vendor" ]; then
            if [ ! "$(ls -A "$PARENT_FOLDER_PATH/public/vendor")" ]; then
                INSTALL_COMPOSER=1
                MOVE_TO_PUBLIC=1
            fi
        else
            INSTALL_COMPOSER=1
        fi
    elif [ ! "$(ls -A "$PARENT_FOLDER_PATH/vendor")" ]; then
        INSTALL_COMPOSER=1
    fi

    if [ "$INSTALL_COMPOSER" = 1 ]; then
        VERIFICA_COMPOSER=$(which "composer")
        if [ -z $VERIFICA_COMPOSER ]; then
            echo "Composer is not installed"
            exit 1
        else
            echo "Downloading dependencies"
            composer install
            if [ "$MOVE_TO_PUBLIC" = 1 ]; then
                mv "$PARENT_FOLDER_PATH/vendor" "$PARENT_FOLDER_PATH/public"
            fi
        fi
    fi
fi

# Update locales if necessary
if [ -d "$PARENT_FOLDER_PATH/locales" ]; then
    if [ -f "$PARENT_FOLDER_PATH/locales/localazy.keys.json" ]; then
        read -p "Are translations up to date? [Y/n] " -n 1 -r
        echo "\n";
        if [[ ! $REPLY =~ ^[Yy]$ ]]; then
            if [ -f "$PARENT_FOLDER_PATH/tools/extract_template.sh" ]; then
                echo "Extract locales"
                ./tools/extract_template.sh
            elif [ -f "$PARENT_FOLDER_PATH/tools/generate_locales.sh" ]; then
                echo "Generate locales"
                ./tools/generate_locales.sh
            fi
        fi
    fi
fi

# Clean code with PHP CS Fixer
if [ -f "$PARENT_FOLDER_PATH/tools/php-cs-fixer.sh" ]; then
    echo "Initiating PHP CS Fixer"
    chmod +x $PARENT_FOLDER_PATH/tools/php-cs-fixer.sh
    bash $PARENT_FOLDER_PATH/tools/php-cs-fixer.sh
    # The package is built from the committed files, so a style fix made here would not ship.
    if [ -n "$(git status --porcelain)" ]; then
        echo "PHP CS Fixer changed these files; review and commit them, then package again:"
        git status --short
        exit 1
    fi
fi

# Perform PHPStan analysis
if [ -f "$PARENT_FOLDER_PATH/tools/phpstan.sh" ]; then
    echo "Initiating PHPStan analysis"
    chmod +x $PARENT_FOLDER_PATH/tools/phpstan.sh
    bash $PARENT_FOLDER_PATH/tools/phpstan.sh
fi

# remove old tmp files
if [ -e /tmp/$PLUGINNAME ]; then
    echo "Delete existing temp directory"
    rm -rf /tmp/$PLUGINNAME
fi

echo "Copy to  /tmp directory"
git checkout-index -a -f --prefix=/tmp/$PLUGINNAME/

if [ -e vendor ]; then
    cp -R vendor/ /tmp/$PLUGINNAME/
fi

echo "Move to this directory"
cd /tmp/$PLUGINNAME

echo "Delete various scripts and directories"
# array of files and folders to delete
FILES_TO_DELETE=(
    # github files
    ".github"
    ".gitignore"
    ".gitattributes"
    ".keep"
    "ISSUE_TEMPLATE.md"
    "PULL_REQUEST_TEMPLATE.md"
    # development folders
    "tools"
    "tests"
    # internal plans, findings and manual sources (also export-ignored)
    "docs"
    "phpunit"
    # internal process docs, not part of the shipped plugin
    "CONTRIBUTING.md"
    "GETTING_STARTED.md"
    # CI/CD config files
    ".php-cs-fixer.php"
    ".phpcs.xml"
    ".twig_cs.dist.php"
    "phpstan.neon"
    # Node tooling (manual generator, browser tests)
    "package.json"
    "package-lock.json"
    ".composer.hash"
    "phpunit.xml.dist"
    "locales/localazy*"
    "locales/*.pot"
    "RoboFile.php"
    ".travis.yml"
    ".coveralls.yml"
    ".tx"
    # Marketplace files
    "$PLUGINNAME.xml"
    "screenshots"
    )

# loop through the array and delete each file
# entries are left unquoted on purpose so wildcard entries (locales/*.pot) expand
for pattern in "${FILES_TO_DELETE[@]}"; do
    for file in $pattern; do
        if [ -e "$file" ]; then
            rm -rf "$file"
        fi
    done
done

# CLAUDE.md files are developer-only AI assistant instructions, not part of
# the shipped plugin; remove them wherever they appear in the tree.
find . -iname "CLAUDE.md" -type f -delete

# if exist composer.json, use composer install --no-dev
if [ -f composer.json ]; then
    echo "Removing development dependencies"
    composer install --no-dev --quiet
    # composer install recreates the lock file; it is a development file
    rm -f composer.lock
fi

cd ..

PACKAGE_NAME="glpi-$PLUGINNAME-$RELEASE"
echo "Creating release package: $PACKAGE_NAME.tar.bz2"
tar cjf "$PACKAGE_NAME.tar.bz2" $PLUGINNAME

cd $INIT_PWD

rm -rf /tmp/$PLUGINNAME

echo "The Tarball is in the /tmp directory"
