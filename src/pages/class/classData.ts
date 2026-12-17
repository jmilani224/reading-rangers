// Shared shapes and the write helper for the class page (#13).

export type Student = { id: string; first_name: string; last_name: string; grade: number; active: boolean }
export type ClassRow = { id: string; name: string; grade: number; event_id: string; school_id: string; code: string | null }

// Runs one write and reports its error in words; "no row back" means RLS refused it.
export async function write(action: () => PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>): Promise<string | null> {
  try {
    const { data, error } = await action()
    if (error) return error.message
    if (!data || data.length === 0) return 'Nothing was changed. Reload the page and try again.'
    return null
  } catch (caught) {
    console.error('A class page change failed', caught)
    return 'Could not reach the server. Try again.'
  }
}
