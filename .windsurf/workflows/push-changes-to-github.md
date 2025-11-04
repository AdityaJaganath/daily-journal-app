---
description: Add code and commit changes to repository for Daily Journal App
auto_execution_mode: 1
---

-name; genereate code for new feature
  descripton: genereate or updatre files for the daily journal appwith new changes.
  run:  | 
     #Use cascade to add or modify the code as per the feature request.
     #For example, add weather widget, styling or bug fixes.
     #This step interacts with windsurf AI to produce or update code files like index.html, styles.css and app.js
      #Example prompt (to be adapted as needed):
      #"Add code to intergreate the weather widget with Tailwind styling into the daily journal app."

-name: Stage changed files
   description : Stage all modified and new files to git.
    run:  |
            git add .

- name : Commit changes to git repository
   description : commit the staged changes with a clear message.
    run:  |
            git commit -m "Add new features and updates to daily journal app"

- name : Push to remote repository
    description : Push the commited changes upstream.
    run:  |
git remote add origin https://github.com/AdityaJaganath/daily-journal-app.git