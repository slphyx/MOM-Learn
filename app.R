# MOM Learn on shinyapps.io
#
# The site is plain HTML/CSS/JS: every question is answered in the browser from
# data.js, and there is nothing for R to compute. Shiny already serves everything
# under www/ as static files, so this app is a thin shell that opens the page.
#
# Deploy:
#   install.packages("rsconnect")
#   rsconnect::setAccountInfo(name = "<account>", token = "<token>", secret = "<secret>")
#   rsconnect::deployApp(appName = "mom-learn")

library(shiny)

ui <- fluidPage(
  tags$head(
    tags$title("MOM Learn"),
    # Strip Shiny's default page padding so the site fills the window.
    tags$style(HTML("
      html, body { margin: 0; padding: 0; height: 100%; overflow: hidden; }
      .container-fluid { padding: 0 !important; }
      #site { border: 0; width: 100vw; height: 100vh; display: block; }
    "))
  ),
  # www/index.html is served at /index.html. Keeping it in an iframe means the
  # exact same files work here and on GitHub Pages, with no Shiny-only edits.
  tags$iframe(id = "site", src = "index.html")
)

server <- function(input, output, session) {
  # Intentionally empty. If you later want R in the loop — say, calling the
  # Ultralytics model to show what it predicted after the learner answers —
  # that logic goes here and the page talks to it via Shiny.setInputValue().
}

shinyApp(ui, server)
