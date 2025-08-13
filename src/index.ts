import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { SSEServerTransport } from '@modelcontextprotocol/sdk/server/sse.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  Tool,
  ErrorCode,
  McpError
} from '@modelcontextprotocol/sdk/types.js';
import { ClickUpClient } from './clickup-client';

// Load environment variables
dotenv.config();

// Initialize Express app
const app = express();
app.use(cors());
app.use(express.json());

// Validate environment variables
const CLICKUP_API_KEY = process.env.CLICKUP_API_KEY;
const PORT = process.env.PORT || 8080;
const MCP_API_KEY = process.env.MCP_API_KEY;

if (!CLICKUP_API_KEY) {
  console.error('CLICKUP_API_KEY is required');
  process.exit(1);
}

// Initialize ClickUp client
const clickupClient = new ClickUpClient({
  apiKey: CLICKUP_API_KEY
});

// Define available tools
const TOOLS: Tool[] = [
  // Workspace/Team Tools
  {
    name: 'clickup_list_workspaces',
    description: 'List all available ClickUp workspaces/teams',
    inputSchema: {
      type: 'object',
      properties: {}
    }
  },
  {
    name: 'clickup_list_spaces',
    description: 'List all spaces in a workspace',
    inputSchema: {
      type: 'object',
      properties: {
        workspaceId: {
          type: 'string',
          description: 'The workspace/team ID'
        }
      },
      required: ['workspaceId']
    }
  },
  {
    name: 'clickup_list_folders',
    description: 'List all folders in a space',
    inputSchema: {
      type: 'object',
      properties: {
        spaceId: {
          type: 'string',
          description: 'The space ID'
        }
      },
      required: ['spaceId']
    }
  },
  {
    name: 'clickup_list_lists',
    description: 'List all lists in a folder or space',
    inputSchema: {
      type: 'object',
      properties: {
        folderId: {
          type: 'string',
          description: 'The folder ID (optional)'
        },
        spaceId: {
          type: 'string',
          description: 'The space ID (for folderless lists)'
        }
      }
    }
  },
  // Task Tools
  {
    name: 'clickup_create_task',
    description: 'Create a new task in a list',
    inputSchema: {
      type: 'object',
      properties: {
        listId: {
          type: 'string',
          description: 'The list ID where the task will be created'
        },
        name: {
          type: 'string',
          description: 'Task name'
        },
        description: {
          type: 'string',
          description: 'Task description (supports markdown)'
        },
        assignees: {
          type: 'array',
          items: { type: 'string' },
          description: 'Array of user IDs to assign'
        },
        tags: {
          type: 'array',
          items: { type: 'string' },
          description: 'Array of tags'
        },
        status: {
          type: 'string',
          description: 'Task status'
        },
        priority: {
          type: 'integer',
          description: 'Priority (1=urgent, 2=high, 3=normal, 4=low)'
        },
        dueDate: {
          type: 'string',
          description: 'Due date in Unix timestamp (milliseconds)'
        },
        startDate: {
          type: 'string',
          description: 'Start date in Unix timestamp (milliseconds)'
        },
        timeEstimate: {
          type: 'integer',
          description: 'Time estimate in milliseconds'
        }
      },
      required: ['listId', 'name']
    }
  },
  {
    name: 'clickup_get_task',
    description: 'Get details of a specific task',
    inputSchema: {
      type: 'object',
      properties: {
        taskId: {
          type: 'string',
          description: 'The task ID'
        }
      },
      required: ['taskId']
    }
  },
  {
    name: 'clickup_update_task',
    description: 'Update an existing task',
    inputSchema: {
      type: 'object',
      properties: {
        taskId: {
          type: 'string',
          description: 'The task ID to update'
        },
        name: {
          type: 'string',
          description: 'New task name'
        },
        description: {
          type: 'string',
          description: 'New task description'
        },
        status: {
          type: 'string',
          description: 'New task status'
        },
        priority: {
          type: 'integer',
          description: 'New priority'
        },
        assignees: {
          type: 'object',
          properties: {
            add: {
              type: 'array',
              items: { type: 'string' },
              description: 'User IDs to add'
            },
            remove: {
              type: 'array',
              items: { type: 'string' },
              description: 'User IDs to remove'
            }
          }
        }
      },
      required: ['taskId']
    }
  },
  {
    name: 'clickup_delete_task',
    description: 'Delete a task',
    inputSchema: {
      type: 'object',
      properties: {
        taskId: {
          type: 'string',
          description: 'The task ID to delete'
        }
      },
      required: ['taskId']
    }
  },
  {
    name: 'clickup_list_tasks',
    description: 'List tasks in a list',
    inputSchema: {
      type: 'object',
      properties: {
        listId: {
          type: 'string',
          description: 'The list ID'
        },
        archived: {
          type: 'boolean',
          description: 'Include archived tasks'
        },
        page: {
          type: 'integer',
          description: 'Page number'
        },
        orderBy: {
          type: 'string',
          description: 'Order by field (created, updated, due_date)'
        },
        reverse: {
          type: 'boolean',
          description: 'Reverse order'
        },
        subtasks: {
          type: 'boolean',
          description: 'Include subtasks'
        },
        statuses: {
          type: 'array',
          items: { type: 'string' },
          description: 'Filter by statuses'
        },
        assignees: {
          type: 'array',
          items: { type: 'string' },
          description: 'Filter by assignees'
        },
        tags: {
          type: 'array',
          items: { type: 'string' },
          description: 'Filter by tags'
        }
      },
      required: ['listId']
    }
  },
  // Comment Tools
  {
    name: 'clickup_add_comment',
    description: 'Add a comment to a task',
    inputSchema: {
      type: 'object',
      properties: {
        taskId: {
          type: 'string',
          description: 'The task ID'
        },
        comment: {
          type: 'string',
          description: 'Comment text (supports markdown)'
        },
        assignee: {
          type: 'string',
          description: 'User ID to assign in comment'
        },
        notify: {
          type: 'boolean',
          description: 'Notify assignees'
        }
      },
      required: ['taskId', 'comment']
    }
  },
  {
    name: 'clickup_get_comments',
    description: 'Get comments for a task',
    inputSchema: {
      type: 'object',
      properties: {
        taskId: {
          type: 'string',
          description: 'The task ID'
        }
      },
      required: ['taskId']
    }
  },
  // List Management Tools
  {
    name: 'clickup_create_list',
    description: 'Create a new list',
    inputSchema: {
      type: 'object',
      properties: {
        name: {
          type: 'string',
          description: 'List name'
        },
        folderId: {
          type: 'string',
          description: 'Folder ID (if creating in a folder)'
        },
        spaceId: {
          type: 'string',
          description: 'Space ID (if creating folderless list)'
        },
        content: {
          type: 'string',
          description: 'List description'
        },
        priority: {
          type: 'integer',
          description: 'List priority'
        },
        status: {
          type: 'string',
          description: 'List status'
        }
      },
      required: ['name']
    }
  },
  // Member Tools
  {
    name: 'clickup_get_members',
    description: 'Get team members',
    inputSchema: {
      type: 'object',
      properties: {
        workspaceId: {
          type: 'string',
          description: 'The workspace/team ID'
        }
      },
      required: ['workspaceId']
    }
  },
  // Time Tracking Tools
  {
    name: 'clickup_add_time_entry',
    description: 'Add a time entry',
    inputSchema: {
      type: 'object',
      properties: {
        workspaceId: {
          type: 'string',
          description: 'The workspace/team ID'
        },
        taskId: {
          type: 'string',
          description: 'Task ID for the time entry'
        },
        start: {
          type: 'string',
          description: 'Start time (Unix timestamp in ms)'
        },
        end: {
          type: 'string',
          description: 'End time (Unix timestamp in ms)'
        },
        description: {
          type: 'string',
          description: 'Time entry description'
        }
      },
      required: ['workspaceId', 'start', 'end']
    }
  },
  {
    name: 'clickup_get_time_entries',
    description: 'Get time entries',
    inputSchema: {
      type: 'object',
      properties: {
        workspaceId: {
          type: 'string',
          description: 'The workspace/team ID'
        },
        startDate: {
          type: 'string',
          description: 'Start date (Unix timestamp in ms)'
        },
        endDate: {
          type: 'string',
          description: 'End date (Unix timestamp in ms)'
        },
        assignee: {
          type: 'string',
          description: 'Filter by assignee ID'
        }
      },
      required: ['workspaceId']
    }
  }
];

// Create MCP server
const server = new Server({
  name: 'clickup-mcp-server',
  version: '1.0.0'
}, {
  capabilities: {
    tools: {}
  }
});

// Handle list tools request
server.setRequestHandler(ListToolsRequestSchema, async () => {
  return {
    tools: TOOLS
  };
});

// Handle tool execution
server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args = {} } = request.params;

  try {
    switch (name) {
      // Workspace/Team Tools
      case 'clickup_list_workspaces':
        const teams = await clickupClient.getTeams();
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(teams, null, 2)
            }
          ]
        };

      case 'clickup_list_spaces':
        const spaces = await clickupClient.getSpaces(args.workspaceId as string);
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(spaces, null, 2)
            }
          ]
        };

      case 'clickup_list_folders':
        const folders = await clickupClient.getFolders(args.spaceId as string);
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(folders, null, 2)
            }
          ]
        };

      case 'clickup_list_lists':
        let lists;
        if (args.folderId) {
          lists = await clickupClient.getLists(args.folderId as string);
        } else if (args.spaceId) {
          lists = await clickupClient.getFolderlessLists(args.spaceId as string);
        } else {
          throw new Error('Either folderId or spaceId is required');
        }
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(lists, null, 2)
            }
          ]
        };

      // Task Tools
      case 'clickup_create_task':
        const taskData: any = {
          name: args.name,
          description: args.description,
          assignees: args.assignees,
          tags: args.tags,
          status: args.status,
          priority: args.priority,
          due_date: args.dueDate,
          start_date: args.startDate,
          time_estimate: args.timeEstimate
        };
        const newTask = await clickupClient.createTask(args.listId as string, taskData);
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(newTask, null, 2)
            }
          ]
        };

      case 'clickup_get_task':
        const task = await clickupClient.getTask(args.taskId as string);
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(task, null, 2)
            }
          ]
        };

      case 'clickup_update_task':
        const updates: any = {};
        if (args.name) updates.name = args.name;
        if (args.description) updates.description = args.description;
        if (args.status) updates.status = args.status;
        if (args.priority) updates.priority = args.priority;
        if (args.assignees) updates.assignees = args.assignees;
        
        const updatedTask = await clickupClient.updateTask(args.taskId as string, updates);
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(updatedTask, null, 2)
            }
          ]
        };

      case 'clickup_delete_task':
        const taskIdToDelete = args.taskId as string;
        await clickupClient.deleteTask(taskIdToDelete);
        return {
          content: [
            {
              type: 'text',
              text: `Task ${taskIdToDelete} deleted successfully`
            }
          ]
        };

      case 'clickup_list_tasks':
        const taskOptions: any = {
          archived: args.archived,
          page: args.page,
          order_by: args.orderBy,
          reverse: args.reverse,
          subtasks: args.subtasks,
          statuses: args.statuses,
          assignees: args.assignees,
          tags: args.tags
        };
        const tasks = await clickupClient.getTasks(args.listId as string, taskOptions);
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(tasks, null, 2)
            }
          ]
        };

      // Comment Tools
      case 'clickup_add_comment':
        const commentOptions: any = {
          assignee: args.assignee,
          notify_all: args.notify
        };
        const comment = await clickupClient.createComment(
          args.taskId as string,
          args.comment as string,
          commentOptions
        );
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(comment, null, 2)
            }
          ]
        };

      case 'clickup_get_comments':
        const comments = await clickupClient.getComments(args.taskId as string);
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(comments, null, 2)
            }
          ]
        };

      // List Management Tools
      case 'clickup_create_list':
        let newList;
        const listOptions = {
          content: args.content,
          priority: args.priority,
          status: args.status
        };
        
        if (args.folderId) {
          newList = await clickupClient.createList(args.folderId as string, args.name as string, listOptions);
        } else if (args.spaceId) {
          newList = await clickupClient.createFolderlessList(args.spaceId as string, args.name as string, listOptions);
        } else {
          throw new Error('Either folderId or spaceId is required');
        }
        
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(newList, null, 2)
            }
          ]
        };

      // Member Tools
      case 'clickup_get_members':
        const members = await clickupClient.getMembers(args.workspaceId as string);
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(members, null, 2)
            }
          ]
        };

      // Time Tracking Tools
      case 'clickup_add_time_entry':
        const timeData = {
          start: parseInt(args.start as string),
          end: parseInt(args.end as string),
          description: args.description,
          task: args.taskId
        };
        const timeEntry = await clickupClient.createTimeEntry(args.workspaceId as string, timeData);
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(timeEntry, null, 2)
            }
          ]
        };

      case 'clickup_get_time_entries':
        const timeOptions: any = {
          start_date: args.startDate,
          end_date: args.endDate,
          assignee: args.assignee
        };
        const timeEntries = await clickupClient.getTimeEntries(args.workspaceId as string, timeOptions);
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(timeEntries, null, 2)
            }
          ]
        };

      default:
        throw new McpError(
          ErrorCode.MethodNotFound,
          `Unknown tool: ${name}`
        );
    }
  } catch (error: any) {
    throw new McpError(
      ErrorCode.InternalError,
      `Tool execution failed: ${error.message}`
    );
  }
});

// Health check endpoint
app.get('/health', (_req, res) => {
  res.json({ status: 'healthy', service: 'clickup-mcp-server' });
});

// MCP SSE endpoint with authentication
app.get('/mcp/sse', (req, res) => {
  // Check for API key authentication if configured
  if (MCP_API_KEY) {
    const authHeader = req.headers.authorization;
    if (!authHeader || authHeader !== `Bearer ${MCP_API_KEY}`) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
  }

  const transport = new SSEServerTransport('/mcp/sse', res);
  server.connect(transport);
});

// Start the server
app.listen(PORT, () => {
  console.log(`ClickUp MCP Server running on port ${PORT}`);
  console.log(`Health check: http://localhost:${PORT}/health`);
  console.log(`MCP endpoint: http://localhost:${PORT}/mcp/sse`);
});