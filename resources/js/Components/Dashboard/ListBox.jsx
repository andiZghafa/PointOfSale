import React from 'react'
import { Listbox } from '@headlessui/react'
import { IconChevronDown, IconCircle, IconCircleFilled } from '@tabler/icons-react'
export default function ListBox({ selected, data, setSelected, label, errors }) {

    const preview = selected.length ?
        selected.length >= 4 ? `jumlah hak akses terpilih ${selected.length}` :
            selected.map((item) => item.name).join(', ')
        :
        'Pilih Hak Akses'

    return (
        <div className='flex flex-col gap-2'>
            <label className='text-gray-600 text-sm'>{label}</label>
            <Listbox value={selected} onChange={setSelected} multiple by="id">
                <Listbox.Button className={'flex w-full items-center justify-between gap-3 rounded-md border border-gray-200 bg-white px-3 py-2 text-left text-sm text-gray-700 focus:border-gray-300 focus:outline-none focus:ring-2 focus:ring-primary-500/20 dark:border-gray-800 dark:bg-gray-900 dark:text-gray-300 dark:focus:border-gray-700'}>
                    <span className="min-w-0 truncate">{preview}</span>
                    <IconChevronDown className="shrink-0" size={20} strokeWidth={1.5} />
                </Listbox.Button>
                <Listbox.Options className={'grid max-h-80 grid-cols-1 gap-2 overflow-y-auto overscroll-contain rounded-lg border bg-gray-100 p-3 focus:outline-none dark:border-gray-900 dark:bg-gray-950 sm:grid-cols-2'}>
                    {data.map((item) => (
                        <Listbox.Option key={item.id} value={item} className="min-w-0">
                            {({ active, selected }) => (
                                <div
                                    className={`flex h-full cursor-pointer items-start gap-2 rounded-lg border px-3 py-2 text-sm transition-colors dark:border-gray-800 ${active ? 'bg-primary-50 text-primary-800 dark:bg-primary-950/40 dark:text-primary-300' : 'bg-white text-gray-700 dark:bg-gray-900 dark:text-gray-400'}`}>
                                    {selected ? <IconCircleFilled size={15} strokeWidth={1.5} className='mt-0.5 shrink-0 text-primary-500' /> : <IconCircle size={15} strokeWidth={1.5} className="mt-0.5 shrink-0" />}
                                    <span className="min-w-0 break-words">{item.name}</span>
                                </div>
                            )}
                        </Listbox.Option>
                    ))}
                </Listbox.Options>
            </Listbox>
            {errors && (
                <small className='text-xs text-red-500'>{errors}</small>
            )}
        </div>
    )
}
