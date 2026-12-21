# Open CINDER from a fresh clone

The seven Cinder.part files form a single Git bundle. From a clean clone on main with a configured Git identity, run these commands in Bash (Linux or Git Bash on Windows).

    bash import-cinder.sh
    bash start-t3.sh

The first command verifies the checksum, restores the code, and commits the import locally. It preserves the baseline and research branches. It does not push. To publish the expanded files once, run `git push origin HEAD baseline feature/05-unified-simulation`. After that, future clones only need the launcher. Use a private port and sign in directly with OpenAI.

For Windows with T3 Desktop installed, open the expanded CinderProject folder in T3 instead of running the second command.
