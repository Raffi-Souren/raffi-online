"use client"

import { ExternalLink, Github, Sparkles, FlaskConical } from "lucide-react"
import { PROJECTS as projects } from "@/data/projects"

export default function ProjectsWindow() {
  return (
    <div className="flex flex-col h-full min-h-0 bg-gray-50 overflow-hidden">
      {/* Header */}
      <div className="flex-shrink-0 p-4 border-b border-gray-200 bg-white">
        <div className="flex items-center gap-2 mb-1">
          <Sparkles className="w-5 h-5 text-blue-600" />
          <h2 className="text-lg font-semibold text-gray-900">Projects</h2>
        </div>
        <p className="text-sm text-gray-500">Things I've built</p>
      </div>

      {/* Projects List - Added min-h-0 for proper scroll */}
      <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4">
        {projects.map((project, index) => (
          <div
            key={index}
            className="bg-white p-4 hover:shadow-sm transition-shadow"
            style={{ border: "1px solid #b9c7d9", borderRadius: 6 }}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex-1 min-w-0">
                <h3 className="font-semibold text-gray-900 mb-1">{project.name}</h3>
                <p className="text-sm text-gray-600 mb-3">{project.description}</p>

                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="px-2 py-1 bg-gray-100 text-gray-600 rounded">{project.year}</span>
                  <span className="px-2 py-1 bg-blue-50 text-blue-700 rounded">{project.madeWith}</span>
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <a
                  href={project.github}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="tap-target flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 rounded transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
                >
                  <Github className="w-3.5 h-3.5" />
                  Code
                </a>
                {project.lab && (
                  <a
                    href={project.lab}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="tap-target flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-purple-600 hover:bg-purple-700 rounded transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
                  >
                    <FlaskConical className="w-3.5 h-3.5" />
                    Lab
                  </a>
                )}
                {project.demo && (
                  <a
                    href={project.demo}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="tap-target flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Demo
                  </a>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Footer - Added flex-shrink-0 to prevent footer from being hidden */}
      <div className="flex-shrink-0 p-3 border-t border-gray-200 bg-white">
        <a
          href="https://github.com/Raffi-Souren"
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center justify-center gap-2 text-sm text-gray-600 hover:text-gray-900 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-700"
        >
          <Github className="w-4 h-4" />
          View all on GitHub
        </a>
      </div>
    </div>
  )
}
