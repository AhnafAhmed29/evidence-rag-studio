# Publish the source to GitHub

1. Open a clean project folder in VS Code. Keep the two lockfiles, `.env.example`,
   `LICENSE`, and `THIRD_PARTY_NOTICES.md`. Leave out real environment files, private
   documents, databases, backups, downloaded models, and build output.
2. Run the README checks. On GitHub, create an empty repository named `evidence-rag-studio`.
   You can start private. Leave the README, license, and ignore template unchecked because
   this project already provides them.
3. From the project root, initialize Git and inspect what will be committed:

   ```powershell
   git init -b main
   python scripts/check_repository_hygiene.py
   git add .
   git diff --cached --name-only
   git diff --cached --check
   ```

   Scan the staged contents for credentials. Ignore rules do not untrack files from an existing
   history. If you are updating an existing repository, work on a branch from its checkout and
   use a pull request instead of initializing or force-pushing.
4. Commit and push. Replace `YOUR-USERNAME` with your GitHub username:

   ```powershell
   git commit -m "Initial release of Evidence RAG Studio"
   git remote add origin https://github.com/YOUR-USERNAME/evidence-rag-studio.git
   git push -u origin main
   ```

5. Check the first GitHub Actions run. Enable Dependabot alerts and secret scanning or push
   protection where available. Make the repository public when you are ready to share it.

Use the existing **Apache-2.0** license for the project source and original fixtures. Preserve
third-party notices and only redistribute content you have the right to share. Publishing the
repository does not deploy the app or make its localhost services public.

[GitHub upload guide](https://docs.github.com/en/migrations/importing-source-code/using-the-command-line-to-import-source-code/adding-locally-hosted-code-to-github?platform=windows)
