---
created: 2025-09-05T08:16:39Z
last_updated: 2025-09-05T08:16:39Z
version: 1.0
author: Claude Code PM System
---

# Project Structure

## Root Directory Overview

```
todoList/
├── .claude/                    # Project management system
│   ├── context/               # Project context documentation (9 files)
│   ├── epics/                 # Epic and task management
│   │   └── todo-list/         # Completed todo-list epic
│   ├── prds/                  # Product Requirements Documents
│   ├── rules/                 # Development rules and guidelines
│   └── scripts/               # PM automation scripts
├── css/                       # Stylesheet files
│   ├── style.css             # Core application styles
│   ├── responsive.css        # Responsive design breakpoints
│   └── mobile.css            # Mobile-specific optimizations
├── js/                        # JavaScript modules
│   ├── models.js             # Data model definitions (Task, AppState)
│   ├── utils.js              # Shared utility functions and constants
│   ├── storage.js            # LocalStorage abstraction layer
│   ├── taskManager.js        # Business logic and task operations
│   ├── touchHandler.js       # Mobile touch interaction handlers
│   └── app.js                # Main application controller
├── tests/                     # Testing infrastructure
│   ├── data-layer.test.js    # Comprehensive data layer tests
│   └── test-runner.html      # Browser-based test execution environment
├── index.html                 # Main application entry point
├── test.html                  # Development testing page
├── README.md                  # Project documentation and PM system info
└── CLAUDE.md                  # Claude Code guidance and architecture notes
```

## Directory Organization

### Application Core (`/`)
- **index.html**: Complete application entry point with all dependencies loaded
- **test.html**: Lightweight testing page for development validation
- **README.md**: Comprehensive project documentation and PM system overview
- **CLAUDE.md**: Technical architecture guidance for Claude Code instances

### Stylesheets (`/css/`)
Layered CSS architecture for maintainability and performance:

- **style.css** (Core): Base styles, components, layout fundamentals
- **responsive.css** (Responsive): Media queries and responsive behaviors for different screen sizes  
- **mobile.css** (Mobile): Touch-specific optimizations and mobile interactions

**Load Order**: style.css → responsive.css → mobile.css (progressive enhancement)

### JavaScript Modules (`/js/`)
Vanilla JavaScript modules with clear dependency hierarchy:

```javascript
// Load sequence (defined in index.html):
1. models.js        // Data structures (Task, AppState classes)
2. utils.js         // Shared utilities and constants
3. storage.js       // LocalStorage abstraction with fallbacks
4. taskManager.js   // Business logic layer (depends on models, storage, utils)
5. touchHandler.js  // Touch interaction handling (independent)
6. app.js          // Main application controller (depends on all above)
```

**Module Pattern**: Each file exports to global window namespace:
- `window.TodoModels` - Data model classes
- `window.TodoUtils` - Utility functions and constants
- `window.TodoStorage` - Storage service abstraction
- `window.TodoTaskManager` - Task management business logic
- `window.TouchHandler` - Touch interaction handlers

### Testing Infrastructure (`/tests/`)
Browser-based testing without external frameworks:

- **test-runner.html**: Full-featured test execution environment with UI
- **data-layer.test.js**: Comprehensive test suite for all data layer functionality
- **Dependencies**: Loads all application modules for integration testing

### Project Management (`/.claude/`)
Claude Code PM system with comprehensive project tracking:

#### Context Documentation (`/.claude/context/`)
- **progress.md**: Current project status and completion tracking
- **project-structure.md**: Directory organization (this file)
- **tech-context.md**: Technology stack and technical decisions
- **system-patterns.md**: Architectural patterns and design decisions
- **product-context.md**: Product requirements and user context
- **project-brief.md**: Project overview and objectives
- **project-overview.md**: Feature summary and capabilities
- **project-vision.md**: Long-term vision and strategic direction
- **project-style-guide.md**: Coding standards and conventions

#### Epic Management (`/.claude/epics/todo-list/`)
- **epic.md**: Implementation plan and technical approach
- **[1-9].md**: Individual task files linked to GitHub Issues
- **execution-status.md**: Real-time execution tracking

## File Naming Conventions

### JavaScript Files
- **Descriptive names**: Clear purpose indication (taskManager.js, touchHandler.js)
- **camelCase**: Consistent with JavaScript naming conventions
- **Module clarity**: Each file represents a distinct module or concern

### CSS Files  
- **Purpose-based**: Named for their specific responsibility
- **Hierarchical**: Core → responsive → mobile (increasing specificity)
- **Descriptive**: Clear understanding of what each file contains

### Test Files
- **Domain.test.js pattern**: Clear association with what's being tested
- **Descriptive HTML**: test-runner.html indicates its function

### Documentation Files
- **Kebab-case**: Consistent Markdown file naming
- **Descriptive**: project-structure.md, tech-context.md
- **Organized**: Grouped by type (context/, epics/, prds/)

## Module Dependencies and Relationships

### Data Flow Architecture
```
User Interaction
    ↓
app.js (UI Controller)
    ↓
taskManager.js (Business Logic)
    ↓
storage.js (Persistence Layer)
    ↓
LocalStorage API
```

### Cross-Module Dependencies
```
models.js ←┐
utils.js ←─┼─ taskManager.js ← app.js
storage.js ←┘

touchHandler.js ← app.js (independent module)
```

### Testing Dependencies
```
All application modules → data-layer.test.js → test-runner.html
```

## Architecture Patterns

### Module Organization Pattern
- **Single Responsibility**: Each file has one clear purpose
- **Minimal Coupling**: Dependencies are explicit and minimal
- **Progressive Enhancement**: CSS and JS layer functionality progressively

### Namespace Organization
- **Global Namespace Control**: Structured window object usage
- **Module Exports**: Clear, consistent export patterns
- **Dependency Injection**: Modules access dependencies through well-defined interfaces

### File System Patterns
- **Flat Structure**: Minimal nesting for simplicity
- **Purpose Grouping**: Related files grouped by function (css/, js/, tests/)
- **Clear Separation**: Application code separate from tooling and documentation

## Build and Deployment Structure

### No Build System
- **Static Files**: Direct serving of source files
- **No Compilation**: ES6+ directly supported by target browsers
- **No Bundling**: Individual file loading for development transparency
- **No Transpilation**: Modern JavaScript features used directly

### Deployment Ready
- **Relative Paths**: All asset references work in any hosting environment
- **Self-Contained**: No external dependencies or API calls
- **CDN Compatible**: Static files work with any content delivery network
- **GitHub Pages Ready**: Configured for immediate static hosting

## Performance Optimizations

### File Organization for Performance
- **Minimal HTTP Requests**: 6 JavaScript files, 3 CSS files
- **Logical Loading**: CSS first (render-blocking), then JavaScript
- **Dependency Order**: Critical modules loaded first
- **Size Optimization**: Individual files under 5KB each

### Development Efficiency
- **Clear Mental Model**: File structure mirrors application architecture
- **Easy Navigation**: Logical grouping makes files easy to find
- **Minimal Context Switching**: Related functionality grouped together
- **Self-Documenting**: File names and structure explain the system

This structure reflects the zero-dependency philosophy while maintaining professional organization and developer productivity.